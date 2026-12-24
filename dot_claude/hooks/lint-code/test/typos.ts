/** Unit cases for linters/typos.ts. check.ts runs them. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { Io } from "../core.ts";
import { nodeIo } from "../io.ts";
import { spelling } from "../linters/typos.ts";
import { settings, stub } from "./stub.ts";

/** Runs spelling with a typos that gives `result` and a git that gives `diff`. */
async function report(
  result: Awaited<ReturnType<Io["run"]>>,
  extra: object = {},
  diff = { exitCode: 0, output: "" },
) {
  const typos = stub();
  const notices: string[] = [];
  const output = await spelling(
    ["/r/a.ts", "/r/docs/b c.toml", "/r/new\nline.py", "/o/d.md"],
    {
      ...typos.io,
      run: async (...args) => (await typos.io.run(...args), args[0][0] === "git" ? diff : result),
    },
    { ...settings, root: "/r", notice: (message) => notices.push(message), ...extra },
  );
  return { output, notices, ...typos };
}

// One run reads every file, with paths from the root. A name with a newline is left out.
const finding = (line: number) => `a.ts:${line}:1: error: \`hel\` should be \`help\`\n`;
const found = await report({ exitCode: 2, output: finding(1) });
const flags = ["--format", "brief", "--color", "never", "--force-exclude"];
const shared = ["-c", "/cfg/spelling.toml.tmpl"];
assert.deepEqual(found.ran[0], [
  "typos",
  ...flags,
  ...shared,
  "--no-check-filenames",
  "--file-list",
  "-",
]);
assert.equal(found.inputs[0], "a.ts\ndocs/b c.toml\n/o/d.md");
// A finding asks for a decision. The final verification and the full check only report it.
assert.ok(found.output?.startsWith(`Spelling findings from typos:\n${finding(1)}Decide for each`));
assert.deepEqual(found.notices, []);
const all = await report({ exitCode: 2, output: finding(1) }, { all: true });
assert.deepEqual(all.ran, [["typos", ...flags, ...shared, "--file-list", "-"]]);
for (const { output } of [all, await report({ exitCode: 2, output: finding(1) }, { verify: true })])
  assert.equal(output, `Spelling findings from typos:\n${finding(1)}`);
const clean = await report({ exitCode: 0, output: "" });
assert.deepEqual([clean.output, clean.notices], [undefined, []]);
// Only findings on changed lines count: here lines 2, 5, and 6. A removed line adds none.
const diff = {
  exitCode: 0,
  output: "@@ -2 +2 @@\n-a\n+b\n@@ -4,0 +5,2 @@ f\n+c\n+d\n@@ -8 +9,0 @@\n-e\n",
};
const lines = [1, 2, 3, 4, 5, 6, 7, 9].map(finding).join("");
assert.equal(
  (await report({ exitCode: 2, output: lines }, { verify: true }, diff)).output,
  `Spelling findings from typos:\n${[2, 5, 6].map(finding).join("")}`,
);
assert.equal((await report({ exitCode: 2, output: finding(1) }, {}, diff)).output, undefined);
// A git diff that fails, as before the first commit, keeps each finding.
const noHead = { exitCode: 128, output: "fatal: bad revision 'HEAD'\n" };
assert.ok((await report({ exitCode: 2, output: finding(1) }, {}, noHead)).output);
// A typos that cannot start, or that fails, is a coverage gap.
assert.match((await report(undefined)).notices[0]!, /coverage incomplete: typos: could not start/);
assert.match(
  (await report({ exitCode: 78, output: "bad config\n" })).notices[0]!,
  /coverage incomplete: typos: bad config$/,
);
// The language key, "all", and the tool key each turn the check off.
for (const extra of [{ disable: "py spell" }, { disable: "all" }, { toolsOff: new Set(["typos"]) }])
  assert.deepEqual((await report(undefined, extra)).ran, []);
const none = stub();
await spelling([], none.io, settings);
assert.deepEqual(none.ran, []);

// Optional check with the real typos: the flags, the shared words, and the config of the repository.
if (spawnSync("typos", ["--version"]).status === 0) {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "lint-code-typos-")));
  try {
    fs.writeFileSync(`${repo}/a.txt`, "hel certifi\n");
    fs.writeFileSync(`${repo}/skip.txt`, "hel\n");
    const configDir = path.resolve(import.meta.dirname, "../config");
    const real = async () => {
      const notices: string[] = [];
      const output = await spelling([`${repo}/a.txt`, `${repo}/skip.txt`], nodeIo(repo), {
        configDir,
        root: repo,
        verify: true,
        notice: (message) => notices.push(message),
      });
      assert.deepEqual(notices, []);
      return output ?? "";
    };
    assert.match(await real(), /a\.txt:1:1: error: `hel` should be[^]*skip\.txt:1:1/);
    assert.doesNotMatch(await real(), /certifi/);
    fs.writeFileSync(`${repo}/.typos.toml`, '[files]\nextend-exclude = ["skip.txt"]\n');
    assert.match(await real(), /a\.txt:1:1/);
    assert.doesNotMatch(await real(), /skip\.txt/);
    fs.appendFileSync(`${repo}/.typos.toml`, '[default.extend-words]\nhel = "hel"\n');
    assert.equal(await real(), "");
  } finally {
    fs.rmSync(repo, { recursive: true });
  }
}
