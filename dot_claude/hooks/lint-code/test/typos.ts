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

/** Runs spelling with a typos that gives `result`; returns the notices and the runs. */
async function report(result: Awaited<ReturnType<Io["run"]>>, extra: object = {}) {
  const typos = stub();
  const notices: string[] = [];
  await spelling(
    ["/r/a.ts", "/r/docs/b c.toml", "/r/new\nline.py", "/o/d.md"],
    { ...typos.io, run: async (...args) => (await typos.io.run(...args), result) },
    { ...settings, root: "/r", notice: (message) => notices.push(message), ...extra },
  );
  return { notices, ...typos };
}

// One run reads every file, with paths from the root. A name with a newline is left out.
const found = await report({ exitCode: 2, output: "a.ts:1:1: error: `hel` should be `help`\n" });
assert.deepEqual(found.ran, [
  ["typos", "--format", "brief", "--color", "never", "--force-exclude", "--file-list", "-"],
]);
assert.equal(found.inputs[0], "a.ts\ndocs/b c.toml\n/o/d.md");
// A finding is a notice that asks for no correction.
assert.deepEqual(found.notices, [
  "Spelling report from typos. This is a report, not a request for a correction:\na.ts:1:1: error: `hel` should be `help`",
]);
assert.deepEqual((await report({ exitCode: 0, output: "" })).notices, []);
// A typos that cannot start, or that fails, is a coverage gap.
assert.match((await report(undefined)).notices[0]!, /coverage incomplete: typos: could not start/);
assert.match(
  (await report({ exitCode: 78, output: "bad config\n" })).notices[0]!,
  /coverage incomplete: typos: bad config$/,
);
// The language key, "all", and the tool key each turn the report off.
for (const extra of [{ disable: "py spell" }, { disable: "all" }, { toolsOff: new Set(["typos"]) }])
  assert.deepEqual((await report(undefined, extra)).ran, []);
const none = stub();
await spelling([], none.io, settings);
assert.deepEqual(none.ran, []);

// Optional check with the real typos: the flags, and the config of the repository.
if (spawnSync("typos", ["--version"]).status === 0) {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "lint-code-typos-")));
  try {
    fs.writeFileSync(`${repo}/a.txt`, "hel\n");
    fs.writeFileSync(`${repo}/skip.txt`, "hel\n");
    const real = async () => {
      const notices: string[] = [];
      await spelling([`${repo}/a.txt`, `${repo}/skip.txt`], nodeIo(repo), {
        ...settings,
        root: repo,
        notice: (message) => notices.push(message),
      });
      return notices.join("\n");
    };
    assert.match(await real(), /a\.txt:1:1: error: `hel` should be[^]*skip\.txt:1:1/);
    fs.writeFileSync(`${repo}/.typos.toml`, '[files]\nextend-exclude = ["skip.txt"]\n');
    assert.match(await real(), /a\.txt:1:1/);
    assert.doesNotMatch(await real(), /skip\.txt/);
    fs.appendFileSync(`${repo}/.typos.toml`, '[default.extend-words]\nhel = "hel"\n');
    assert.equal(await real(), "");
  } finally {
    fs.rmSync(repo, { recursive: true });
  }
}
