/** Cases for linters/doc-refs.ts with real git. check.ts runs them. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { Io } from "../core.ts";
import { nodeIo } from "../io.ts";
import { docRefs } from "../linters/doc-refs.ts";
import { settings } from "./stub.ts";

const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "lint-code-refs-")));
const write = (name: string, text: string) => {
  fs.mkdirSync(path.dirname(`${repo}/${name}`), { recursive: true });
  fs.writeFileSync(`${repo}/${name}`, text);
};
const git = (...args: string[]) => {
  const user = ["-c", "user.name=t", "-c", "user.email=t@example.com"];
  const ran = spawnSync("git", ["-C", repo, "-c", "core.hooksPath=/dev/null", ...user, ...args]);
  assert.equal(ran.status, 0, String(ran.stderr));
};
const notices: string[] = [];
const refs = (files: string[] = [], extra: object = {}, io = nodeIo(repo)) =>
  docRefs(
    files.map((name) => `${repo}/${name}`),
    io,
    { ...settings, root: repo, notice: (message) => notices.push(message), ...extra },
  );
try {
  write("docs/gone.md", "# Gone\n");
  write("docs/moved.md", "# Moved\n");
  write("docs/kept.md", "# Kept\n\n```sh\n# lost\n```\n\nCafé\n----\n\n## Twice\n\n## Twice\n");
  write("tool/docs/own.md", "# Own\n");
  write(
    "Dockerfile",
    [
      "# See docs/gone.md.",
      "# See docs/kept.md#café and docs/kept.md#twice-1.",
      "# See docs/kept.md#lost.",
      "# See docs/kept.md#twice-2.",
      "# See docs/never.md, https://example.com/docs/gone.md and other/docs/gone.md.",
      "# See docs/gone.mdx and docs/gone.md.tmpl.",
    ].join("\n"),
  );
  write("tool/a b.sh", "# See docs/own.md and docs/moved.md.\n");
  // A tracked file counts also when .gitignore matches it.
  write(".gitignore", "a b.sh\n");
  git("init", "-q");
  // Before the first commit no document is deleted.
  assert.equal(await refs(), undefined);
  git("add", "--force", ".");
  git("commit", "-qm", "base");
  assert.equal(await refs(), undefined);

  // A deleted or moved document gives a finding in the files that did not change.
  const gone = "Dockerfile:1: docs/gone.md: the document was deleted or moved\n";
  const moved = "tool/a b.sh:1: docs/moved.md: the document was deleted or moved\n";
  // A comment in a code block is not a heading, and the document has two headings Twice, not three.
  const lost =
    "Dockerfile:3: docs/kept.md#lost: the document has no such heading\n" +
    "Dockerfile:4: docs/kept.md#twice-2: the document has no such heading\n";
  fs.rmSync(`${repo}/docs/gone.md`);
  git("mv", "docs/moved.md", "docs/new.md");
  assert.equal(await refs(), gone + moved);
  // A git setting of the user that changes the output or the options of git grep has no effect.
  for (const key of ["grep.column", "submodule.recurse"]) {
    git("config", key, "true");
    assert.equal(await refs(), gone + moved, key);
    assert.deepEqual(notices, []);
    git("config", "--unset", key);
  }
  // A heading counts only for a selected document.
  const rumdl = spawnSync("rumdl", ["--version"]).status === 0;
  if (rumdl) assert.equal(await refs(["docs/kept.md"]), gone + lost + moved);

  // After the commit only the full check, which reads the history, finds the paths.
  git("add", ".");
  git("commit", "-qm", "delete");
  assert.equal(await refs(), undefined);
  assert.equal(await refs([], { all: true }), gone + moved);
  if (rumdl) assert.equal(await refs(["docs/kept.md"], { all: true }), gone + lost + moved);
  for (const extra of [
    { disable: "py refs" },
    { disable: "all" },
    { toolsOff: new Set(["doc-refs"]) },
  ])
    assert.equal(await refs([], { all: true, ...extra }), undefined);
  // A document that came back is not dead.
  write("docs/gone.md", "# Gone\n");
  assert.equal(await refs([], { all: true }), moved);
  assert.deepEqual(notices, []);

  // A command that fails is a coverage gap, and the other findings stay.
  const failing = (word: string): Io => {
    const io = nodeIo(repo);
    return {
      ...io,
      run: async (argv, options) =>
        argv.includes(word) ? { exitCode: -1, output: "timed out" } : io.run(argv, options),
    };
  };
  for (const [word, files, found] of [
    ["log", [], undefined],
    ["grep", [], undefined],
    ["rumdl", ["docs/kept.md"], moved],
  ] as [string, string[], string | undefined][]) {
    assert.equal(await refs(files, { all: true }, failing(word)), found);
    assert.match(notices.pop()!, /coverage incomplete: doc-refs: .*timed out$/);
    assert.deepEqual(notices, []);
  }
  // The same for a document that the hook cannot read.
  const unreadable = { ...nodeIo(repo), read: () => Promise.reject(new Error("EACCES")) };
  assert.equal(await refs(["docs/kept.md"], { all: true }, unreadable), moved);
  assert.match(notices.pop()!, /coverage incomplete: doc-refs: .*docs\/kept\.md.*EACCES/);
} finally {
  fs.rmSync(repo, { recursive: true });
}
