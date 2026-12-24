/**
 * Self-check for ../core.ts and its adapters: the unit cases, the cases of each formatter through
 * command.ts with the real programs, then the pi, omp, and mod adapters with stubs over the real
 * files.
 *
 * Run: node test/check.ts, from the hook directory. The unit cases of the core, of sweep.ts, and
 * of a formatter module with logic of its own are in test/<module>.ts. They need no formatter and
 * run first, through the imports below. test/oxfmt.ts and test/org-tables.ts hold the cases of
 * those formatters. A formatter that is not on PATH does nothing, so its cases skip with a
 * message instead of passing. The cases here need terraform, shfmt, and ruff, and two of omp.ts
 * also oxfmt.
 */

import "./core.ts";
import "./gofmt.ts";
import "./ruff.ts";
import "./shfmt.ts";
import "./sweep.ts";
import "./oxfmt.ts";
import "./org-tables.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { register } from "../hooks/register.ts";
import { nodeIo } from "../io.ts";
import ompExtension from "../omp.ts";
import extension, { starts } from "../pi.ts";
import { shellFiles } from "../sweep.ts";
import { bash, check, edit, finish, git, has, hookRun, quiet, read, tmp } from "./harness.ts";

// --- io.ts, and the time of the sweep. Here and not in a unit file, because the imports above run
// at the same time, and a timed case then waits for the others. ---

await check("io: a character split across two chunks stays whole", async () => {
  const print = 'process.stdout.write("é".repeat(200_000) + "a")';
  const ran = await nodeIo.run([process.execPath, "-e", `process.stdout.write("a");${print}`], {
    cwd: tmp,
  });
  assert.ok(ran?.stdout === `a${"é".repeat(200_000)}a`);
});
// Node throws for these two, and does not send an error event.
await check("io: a cwd that is a file counts as a missing program", async () =>
  assert.equal(await nodeIo.run(["git", "--version"], { cwd: `${tmp}/gitconfig` }), undefined),
);
await check("io: a too long argument counts as a missing program", async () =>
  assert.equal(await nodeIo.run(["echo", "x".repeat(3_000_000)], { cwd: tmp }), undefined),
);
await check("io: a run ends at its limit, also when a child of it holds stdout", async () => {
  const start = Date.now();
  await nodeIo.run(["sh", "-c", "sleep 5; true"], { cwd: tmp, timeoutMs: 200 });
  assert.ok(Date.now() - start < 3_000, `${Date.now() - start} ms`);
});
await check("sweep: a long word such as base64 text takes linear time", async () => {
  const start = Date.now();
  const none = { stat: async () => undefined, run: async () => undefined };
  await shellFiles({ command: "A".repeat(40_000), cwd: tmp }, ["md"], none);
  assert.ok(Date.now() - start < 1_000, `${Date.now() - start} ms`);
});

const missing = ["terraform", "shfmt", "ruff"].filter((program) => !has(program));
if (missing.length) {
  console.log(
    `SKIP terraform fmt, shfmt, ruff, and the adapters: no ${missing.join(", ")} on PATH`,
  );
  finish();
  process.exit();
}

/** Terraform that terraform fmt changes: the `=` signs are not aligned. */
const RAW = "a   = 1\nbb = 2\n";
const FORMATTED = "a  = 1\nbb = 2\n";
const unformatted = (file: string) => fs.writeFileSync(file, RAW);
const formatted = (what: string, file: string) =>
  check(`format ${what}`, () => assert.equal(read(file), FORMATTED));
const untouched = (what: string, file: string) =>
  check(`skip ${what}`, () => assert.equal(read(file), RAW));

// --- A Write or Edit ---

unformatted(`${tmp}/edit.tf`);
await quiet("edit: prints nothing", edit(`${tmp}/edit.tf`));
await formatted("the .tf file the payload names", `${tmp}/edit.tf`);

unformatted(`${tmp}/edit.tfvars`);
edit(`${tmp}/edit.tfvars`);
await formatted("a .tfvars file", `${tmp}/edit.tfvars`);

unformatted(`${tmp}/edit.tftest.hcl`);
edit(`${tmp}/edit.tftest.hcl`);
await formatted("a .tftest.hcl file", `${tmp}/edit.tftest.hcl`);

if (has("tofu")) {
  for (const extension of ["tofu", "tofutest.hcl"]) {
    unformatted(`${tmp}/edit.${extension}`);
    edit(`${tmp}/edit.${extension}`);
    await formatted(`a .${extension} file`, `${tmp}/edit.${extension}`);
  }
} else console.log("SKIP tofu fmt: no tofu on PATH");

unformatted(`${tmp}/not-tf.txt`);
edit(`${tmp}/not-tf.txt`);
await untouched("a file that no formatter takes", `${tmp}/not-tf.txt`);

await quiet("a file that does not exist", edit(`${tmp}/missing.tf`));

fs.writeFileSync(`${tmp}/bad.tf`, "a   = {\n");
await quiet("a file that does not parse", edit(`${tmp}/bad.tf`));
await check("skip a file that does not parse", () =>
  assert.equal(read(`${tmp}/bad.tf`), "a   = {\n"),
);

// A file in a temp folder is a scratch file, not project code.
const scratch = `${process.env.TMPDIR || "/tmp"}/format-code-scratch.tf`;
unformatted(scratch);
edit(scratch);
await untouched("a file in a temp folder", scratch);
fs.rmSync(scratch);
// A TMPDIR that is only a name prefix of the folder, not a parent, does not skip it.
unformatted(`${tmp}/sibling.tf`);
edit(`${tmp}/sibling.tf`, { TMPDIR: `${tmp}/sib` });
await formatted("a file next to TMPDIR with the same name prefix", `${tmp}/sibling.tf`);

// --- A Bash call ---

const repo = `${tmp}/repo`;
fs.mkdirSync(`${repo}/infra`, { recursive: true });
git(repo, "init", "-q");
unformatted(`${repo}/infra/heredoc.tf`);
bash(repo, "cat > infra/heredoc.tf <<'EOF'\na = 1\nEOF");
await formatted("a relative path, against the payload cwd", `${repo}/infra/heredoc.tf`);

unformatted(`${repo}/one.tf`);
unformatted(`${repo}/two.tfvars`);
bash(repo, `sed -i '' s/x/y/ ${repo}/one.tf && sed -i '' s/x/y/ ${repo}/two.tfvars`);
await formatted("the first of two files in one command", `${repo}/one.tf`);
await formatted("the second of two files in one command", `${repo}/two.tfvars`);

unformatted(`${repo}/notes.txt`);
bash(repo, `printf x > ${repo}/notes.txt`);
await untouched("a command that names no path a formatter takes", `${repo}/notes.txt`);

// The sweep also takes a file that the call changed without a name for it,
// such as one that a script wrote.
unformatted(`${repo}/generated.tf`);
bash(repo, "./generate.sh");
await formatted("a changed file that the command does not name", `${repo}/generated.tf`);

await quiet("a named path that does not exist", bash(repo, `rm ${repo}/gone.tf`));

// A path below a file, such as a typo or a sed script, has no folder to start git in.
unformatted(`${repo}/below.tf`);
await quiet("a path below a file", bash(repo, `touch below.tf; ls ${repo}/one.tf/x`));
await formatted("the other file of a command that names a path below a file", `${repo}/below.tf`);

// Write and commit in one call: the commit holds the unformatted file, so
// the hook names the file in the amend hint.
unformatted(`${repo}/committed.tf`);
git(repo, "add", "-A");
git(repo, "commit", "-qm", "seed");
const ran = bash(repo, `touch ${repo}/committed.tf\ngit commit -am infra`);
await formatted("a file the command committed", `${repo}/committed.tf`);
await check("hint: names the file", () => {
  const out = JSON.parse(ran.stdout) as {
    hookSpecificOutput: { hookEventName: string; additionalContext: string };
  };
  assert.equal(out.hookSpecificOutput.hookEventName, "PostToolUse");
  assert.match(out.hookSpecificOutput.additionalContext, /committed\.tf/);
});

// The sweep must not write the index of the repository: its lock makes a `git commit` of another
// session fail. A tracked file with a new mtime and the same text makes `git diff` write it.
fs.utimesSync(`${repo}/one.tf`, 0, 0);
const index = () => fs.statSync(`${repo}/.git/index`).ino;
const inode = index();
bash(repo, "echo x");
await check("sweep: leaves the git index alone", () => assert.equal(index(), inode));

// `git -C <dir> commit` also commits, so the hint comes.
unformatted(`${repo}/dash-c.tf`);
git(repo, "add", "-A");
git(repo, "commit", "-qm", "dash-c");
const dashC = bash(repo, `touch ${repo}/dash-c.tf && git -C ${repo} commit -am infra`);
await check("hint: also after git -C <dir> commit", () => assert.match(dashC.stdout, /dash-c\.tf/));

// A refused commit leaves the new text out of HEAD, also when HEAD changed the same file: an amend
// would put the new text into that earlier commit.
fs.writeFileSync(`${repo}/refused.tf`, FORMATTED);
git(repo, "add", "-A");
git(repo, "commit", "-qm", "earlier");
unformatted(`${repo}/refused.tf`);
await quiet(
  "hint: none after a refused commit",
  bash(repo, "touch refused.tf; git commit -m infra"),
);
await formatted("a file whose commit was refused", `${repo}/refused.tf`);

// A path the command only read stays as it is: its old mtime says so.
unformatted(`${repo}/read-only.tf`);
fs.utimesSync(`${repo}/read-only.tf`, 0, 0);
bash(repo, `cat ${repo}/read-only.tf > ${repo}/copy.tf`);
await untouched("a path the command only read", `${repo}/read-only.tf`);

// Another session's edit leaves the tree dirty while terraform fmt changed
// nothing, so there is nothing to amend.
fs.writeFileSync(`${repo}/settled.tf`, FORMATTED);
git(repo, "add", "settled.tf");
git(repo, "commit", "-qm", "settled");
fs.appendFileSync(`${repo}/settled.tf`, "# another session\n");
await quiet(
  "hint: none for a file terraform fmt left as it was",
  bash(repo, `git add ${repo}/settled.tf && git commit -m settled`),
);

unformatted(`${repo}/quiet.tf`);
await quiet("hint: none without a commit", bash(repo, `touch ${repo}/quiet.tf`));
await formatted("a file written with no commit", `${repo}/quiet.tf`);

// --- shfmt ---

/** Shell that shfmt changes: a 4-space indent and a double space. */
const RAW_SH = "if true; then\n    echo  a\nfi\n";
const CASE = "case $1 in\na) echo a ;;\nesac\n";
const shfmtFile = (what: string, file: string, want: string) =>
  check(`shfmt: ${what}`, () => assert.equal(read(file), want));

// No .editorconfig above the fixture: the hook passes -i 2 -ci. An
// .editorconfig above $HOME would make shfmt use it instead.
const above = (dir: string): boolean =>
  fs.existsSync(`${dir}/.editorconfig`) || (dir !== "/" && above(path.dirname(dir)));
if (above(tmp)) console.log("SKIP shfmt -i 2: an .editorconfig is above $HOME");
else {
  fs.writeFileSync(`${tmp}/edit.sh`, RAW_SH);
  await quiet("shfmt: edit prints nothing", edit(`${tmp}/edit.sh`));
  await shfmtFile(
    "a 2-space indent with no .editorconfig",
    `${tmp}/edit.sh`,
    "if true; then\n  echo a\nfi\n",
  );
  fs.writeFileSync(`${tmp}/case.sh`, CASE);
  edit(`${tmp}/case.sh`);
  await shfmtFile(
    "an indented case branch with no .editorconfig",
    `${tmp}/case.sh`,
    "case $1 in\n  a) echo a ;;\nesac\n",
  );
}

// An .editorconfig in the repo: shfmt takes its indent, here 4 spaces.
fs.writeFileSync(
  `${repo}/.editorconfig`,
  "root = true\n[*.sh]\nindent_style = space\nindent_size = 4\n",
);
fs.writeFileSync(`${repo}/ec.bash`, "echo  a\n");
fs.writeFileSync(`${repo}/ec.sh`, "if true; then\n  echo a\nfi\n");
edit(`${repo}/ec.sh`);
await shfmtFile(
  "the indent of the .editorconfig",
  `${repo}/ec.sh`,
  RAW_SH.replace("echo  a", "echo a"),
);
bash(repo, "touch ec.bash");
await shfmtFile("a .bash path that a command names", `${repo}/ec.bash`, "echo a\n");

fs.writeFileSync(`${repo}/bad.sh`, "if true; then\n");
await quiet("shfmt: a file that does not parse", edit(`${repo}/bad.sh`));
await shfmtFile("skip a file that does not parse", `${repo}/bad.sh`, "if true; then\n");

fs.writeFileSync(`${repo}/committed.sh`, RAW_SH);
git(repo, "add", "-A");
git(repo, "commit", "-qm", "shell");
const shCommit = bash(repo, "touch committed.sh && git commit -am shell");
await check("shfmt: the hint names the file and shfmt", () =>
  assert.match(shCommit.stdout, /shfmt reformatted.*committed\.sh/),
);
fs.rmSync(`${repo}/.editorconfig`);

// --- gofmt ---

/** Go that gofmt changes: a double space and no tab indent. */
const RAW_GO = "package a\n\nfunc  F() {\nprintln(1)\n}\n";
if (has("gofmt")) {
  const goFile = (what: string, file: string, want: string) =>
    check(`gofmt: ${what}`, () => assert.equal(read(file), want));
  const FORMATTED_GO = "package a\n\nfunc F() {\n\tprintln(1)\n}\n";
  fs.writeFileSync(`${tmp}/edit.go`, RAW_GO);
  await quiet("gofmt: edit prints nothing", edit(`${tmp}/edit.go`));
  await goFile("a .go file the payload names", `${tmp}/edit.go`, FORMATTED_GO);

  fs.mkdirSync(`${repo}/vendor/b`, { recursive: true });
  for (const name of ["swept.go", "vendor/b/b.go"]) fs.writeFileSync(`${repo}/${name}`, RAW_GO);
  bash(repo, "./generate.sh");
  await goFile("a changed file that the command does not name", `${repo}/swept.go`, FORMATTED_GO);
  await goFile("skip a file below vendor", `${repo}/vendor/b/b.go`, RAW_GO);

  fs.writeFileSync(`${repo}/bad.go`, "package a\nfunc F() {\n");
  await quiet("gofmt: a file that does not parse", edit(`${repo}/bad.go`));
  await goFile("skip a file that does not parse", `${repo}/bad.go`, "package a\nfunc F() {\n");
} else console.log("SKIP gofmt: no gofmt on PATH");

// --- ruff format ---

/** Python that ruff format changes: no spaces around `=`. */
const RAW_PY = "x=1\n";
const ruffFile = (what: string, file: string, want: string) =>
  check(`ruff: ${what}`, () => assert.equal(read(file), want));

fs.writeFileSync(`${tmp}/edit.py`, RAW_PY);
await quiet("ruff: edit prints nothing", edit(`${tmp}/edit.py`));
await ruffFile("a .py file the payload names", `${tmp}/edit.py`, "x = 1\n");

fs.writeFileSync(`${repo}/stub.pyi`, "def f(a:int)->int: ...\n");
bash(repo, "touch stub.pyi");
await ruffFile(
  "a .pyi path that a command names",
  `${repo}/stub.pyi`,
  "def f(a: int) -> int: ...\n",
);

fs.writeFileSync(`${repo}/bad.py`, "x=(\n");
await quiet("ruff: a file that does not parse", edit(`${repo}/bad.py`));
await ruffFile("skip a file that does not parse", `${repo}/bad.py`, "x=(\n");

// --force-exclude: the exclude list of the ruff config applies.
fs.mkdirSync(`${repo}/py`);
fs.writeFileSync(`${repo}/py/ruff.toml`, 'exclude = ["skip.py"]\n');
fs.writeFileSync(`${repo}/py/skip.py`, RAW_PY);
await quiet("ruff: an excluded file prints nothing", edit(`${repo}/py/skip.py`));
await ruffFile("skip a file the ruff config excludes", `${repo}/py/skip.py`, RAW_PY);

fs.writeFileSync(`${repo}/committed.py`, RAW_PY);
git(repo, "add", "-A");
git(repo, "commit", "-qm", "python");
const pyCommit = bash(repo, "touch committed.py && git commit -am python");
await check("ruff: the hint names the file and ruff format", () =>
  assert.match(pyCommit.stdout, /ruff format reformatted.*committed\.py/),
);

// ruff prints "1 file left unchanged" for a formatted file: no hint.
git(repo, "commit", "-qam", "formatted");
fs.appendFileSync(`${repo}/committed.py`, "y = 2\n");
await quiet(
  "ruff: no hint for a file ruff format left as it was",
  bash(repo, "touch committed.py && git commit -am settled"),
);

// --- git config agent-hook.format-code.* ---

git(repo, "config", "agent-hook.format-code.shfmt", "false");
fs.writeFileSync(`${repo}/off.sh`, RAW_SH);
unformatted(`${repo}/on.tf`);
edit(`${repo}/off.sh`);
edit(`${repo}/on.tf`);
await shfmtFile("the repository turns off shfmt", `${repo}/off.sh`, RAW_SH);
await formatted("terraform fmt stays on", `${repo}/on.tf`);
git(repo, "config", "agent-hook.format-code.shfmt", "banana");
edit(`${repo}/off.sh`);
await check("shfmt: a value that is not a boolean keeps shfmt on", () =>
  assert.notEqual(read(`${repo}/off.sh`), RAW_SH),
);
git(repo, "config", "agent-hook.format-code.enabled", "no");
unformatted(`${repo}/on.tf`);
edit(`${repo}/on.tf`);
await untouched("the repository turns off the hook", `${repo}/on.tf`);
git(repo, "config", "--remove-section", "agent-hook.format-code");

// --- pi.ts and hooks/register.ts, with stubs over the real files ---

type Handler = (event: unknown, ctx: unknown) => Promise<unknown>;
/** The handlers that an extension registers, by event name. */
const handlers = (load: (api: never) => void) => {
  const found: Record<string, Handler> = {};
  load({ on: (name: string, handler: Handler) => (found[name] = handler) } as never);
  return found;
};
/** A Terraform file that changed 10 s ago: before the call that comes next. */
const stale = (file: string) => {
  unformatted(file);
  const before = new Date(Date.now() - 10_000);
  fs.utimesSync(file, before, before);
};
const pi = handlers(extension);
const piHandler = pi.tool_result;
unformatted(`${repo}/pi.tf`);
await check("pi.ts: formats the file of an edit", async () => {
  const result = await piHandler?.(
    { toolName: "edit", input: { path: "pi.tf" }, content: [] },
    { cwd: repo },
  );
  assert.equal(result, undefined);
  assert.equal(read(`${repo}/pi.tf`), FORMATTED);
});
await check("pi.ts: formats a parent-relative edit path", async () => {
  fs.mkdirSync(`${repo}/sub`);
  unformatted(`${repo}/pi-parent.tf`);
  await piHandler?.(
    { toolName: "edit", input: { path: "../pi-parent.tf" }, content: [] },
    { cwd: `${repo}/sub` },
  );
  assert.equal(read(`${repo}/pi-parent.tf`), FORMATTED);
});
/** Writes each file, and its sibling with or without a leading @. Only the file is formatted. */
const resolves = async (handler: typeof piHandler, cases: (readonly [string, string])[]) => {
  for (const [name, input] of cases) {
    const other = name.startsWith("@") ? name.slice(1) : `@${name}`;
    for (const file of [name, other]) unformatted(`${repo}/${file}`);
    await handler?.({ toolName: "write", input: { path: input }, content: [] }, { cwd: repo });
    assert.equal(read(`${repo}/${name}`), FORMATTED, input);
    assert.equal(read(`${repo}/${other}`), RAW, `${input} formatted ${other}`);
  }
};
const homePath = `~/${path.relative(os.homedir(), repo)}`;
await check("pi.ts: resolves a leading @ and ~ as pi does", () =>
  resolves(piHandler, [
    ["at.tf", "@at.tf"],
    ["at-absolute.tf", `@${repo}/at-absolute.tf`],
    ["tilde.tf", `${homePath}/tilde.tf`],
  ]),
);
await check("pi.ts: forgets the start time of a call that did not run", async () => {
  let start: ReturnType<typeof starts> | undefined;
  const events = handlers((api) => (start = starts(api, ["bash"])));
  await events.tool_call?.({ toolName: "bash", toolCallId: "blocked" }, {});
  await events.tool_execution_end?.({ toolName: "bash", toolCallId: "blocked" }, {});
  assert.equal(start?.("blocked"), undefined);
});
await check("pi.ts: leaves other tools alone", async () => {
  unformatted(`${repo}/pi-read.tf`);
  await piHandler?.(
    { toolName: "read", input: { path: "pi-read.tf" }, content: [] },
    { cwd: repo },
  );
  assert.equal(read(`${repo}/pi-read.tf`), RAW);
});
await check("pi.ts: appends the amend hint to the result", async () => {
  const content = [{ type: "text", text: "committed" }];
  const structuredContent = { output: "committed", exit_code: 0 };
  const input = { command: `touch pi-commit.tf && git commit -am pi` };
  await pi.tool_call?.({ toolName: "bash", toolCallId: "pi-1", input }, { cwd: repo });
  // The call itself writes and commits the file.
  unformatted(`${repo}/pi-commit.tf`);
  git(repo, "add", "-A");
  git(repo, "commit", "-qm", "pi");
  const result = (await piHandler?.(
    { toolName: "bash", toolCallId: "pi-1", input, content, structuredContent },
    { cwd: repo },
  )) as { content: { text: string }[]; structuredContent: unknown };
  assert.equal(result.structuredContent, structuredContent);
  assert.equal(result.content[0]?.text, "committed");
  assert.match(result.content[1]?.text ?? "", /pi-commit\.tf/);
});
await check("pi.ts: leaves a file that changed before the bash call", async () => {
  stale(`${repo}/pi-stale.tf`);
  const event = { toolName: "bash", toolCallId: "pi-2", input: { command: "echo x" }, content: [] };
  await pi.tool_call?.(event, { cwd: repo });
  await piHandler?.(event, { cwd: repo });
  assert.equal(read(`${repo}/pi-stale.tf`), RAW);
});

const ompHandlers = handlers(ompExtension);
const ompHandler = ompHandlers.tool_result;
const omp = (toolName: string, input: object, details?: object) =>
  ompHandler?.({ toolName, input, details, content: [] }, { cwd: repo });
await check("omp.ts: formats each file of a multi-file edit", async () => {
  unformatted(`${repo}/omp-a.tf`);
  unformatted(`${repo}/omp-b.tf`);
  await omp("edit", { paths: ["omp-a.tf", "omp-b.tf"] });
  assert.equal(read(`${repo}/omp-a.tf`), FORMATTED);
  assert.equal(read(`${repo}/omp-b.tf`), FORMATTED);
});
await check("omp.ts: resolves a leading @ and ~ as omp does", () =>
  resolves(ompHandler, [
    ["@omp-at.tf", "@omp-at.tf"],
    ["omp-at-absolute.tf", `@${repo}/omp-at-absolute.tf`],
    ["omp-tilde.tf", `@${homePath}/omp-tilde.tf`],
  ]),
);
/** The details of an omp `resolve` call that applied an `ast_edit` preview. */
const resolved = (file: string, action = "apply") => ({
  action,
  sourceToolName: "ast_edit",
  sourceResultDetails: { applied: true, files: [file] },
});
await check("omp.ts: formats the files of an applied ast_edit", async () => {
  unformatted(`${repo}/omp-ast.tf`);
  await omp("resolve", { reason: "rename" }, resolved("omp-ast.tf"));
  assert.equal(read(`${repo}/omp-ast.tf`), FORMATTED);
});
// The sweep of a bash call skips TypeScript, so only the resolve details name the files of these two
// cases. They need oxfmt.
if (has("oxfmt")) {
  await check("omp.ts: formats an ast_edit that a bash resolve command applied", async () => {
    const raw = "const  a = 1\n";
    for (const name of ["omp-cmd.ts", "omp-reject.ts"]) fs.writeFileSync(`${repo}/${name}`, raw);
    const run = (tool: string, inner: object) => ({ tool, mode: "execute", exitCode: 0, inner });
    await omp(
      "bash",
      { command: "resolve rename" },
      {
        toolCommands: [
          run("resolve", resolved("omp-cmd.ts")),
          run("reject", resolved("omp-reject.ts", "discard")),
        ],
      },
    );
    assert.equal(read(`${repo}/omp-cmd.ts`), "const a = 1;\n");
    assert.equal(read(`${repo}/omp-reject.ts`), raw);
  });
  await check("omp.ts: gives the amend hint when a bash call commits an ast_edit", async () => {
    const file = `${repo}/omp-commit.ts`;
    fs.writeFileSync(file, "const  a = 1\n");
    git(repo, "add", file);
    git(repo, "commit", "-qm", "rename");
    const result = (await omp(
      "bash",
      { command: "resolve rename && git commit -am rename" },
      { toolCommands: [{ tool: "resolve", inner: resolved("omp-commit.ts") }] },
    )) as { content: { text: string }[] } | undefined;
    assert.equal(read(file), "const a = 1;\n");
    assert.match(result?.content[0]?.text ?? "", /omp-commit\.ts/);
  });
} else console.log("SKIP omp.ts: the ast_edit of a bash call: no oxfmt on PATH");
await check("omp.ts: takes the ~ of an ast_edit result as a folder name", async () => {
  fs.mkdirSync(`${repo}/~`);
  unformatted(`${repo}/~/omp-ast.tf`);
  await omp("resolve", { reason: "rename" }, resolved("~/omp-ast.tf"));
  assert.equal(read(`${repo}/~/omp-ast.tf`), FORMATTED);
});
await check("omp.ts: an eval call leaves a file that changed before it", async () => {
  stale(`${repo}/omp-stale.tf`);
  const event = { toolName: "eval", toolCallId: "omp-1", input: { code: "1" }, content: [] };
  await ompHandlers.tool_call?.(event, { cwd: repo });
  await ompHandler?.(event, { cwd: repo });
  assert.equal(read(`${repo}/omp-stale.tf`), RAW);
});
await check("omp.ts: formats a write, and the files of a bash call", async () => {
  unformatted(`${repo}/omp-write.tf`);
  await omp("write", { path: "omp-write.tf" });
  assert.equal(read(`${repo}/omp-write.tf`), FORMATTED);
  unformatted(`${repo}/omp-bash.tf`);
  await omp("bash", { command: "touch omp-bash.tf" });
  assert.equal(read(`${repo}/omp-bash.tf`), FORMATTED);
});

type Hook = (...args: unknown[]) => Promise<unknown>;
const modHooks = new Map<string, Hook>();
register(
  ((event: string, ...rest: unknown[]) => modHooks.set(event, rest.at(-1) as Hook)) as never,
  {} as never,
);
const modHook = modHooks.get("tool.call");
// The deferred calls of code mode go under $HOME/.cache.
const home = `${tmp}/home`;
fs.mkdirSync(home);
const stub$ = {
  session: { cwd: async () => repo, id: async () => "s1" },
  env: { get: async (name: string) => (name === "HOME" ? home : undefined) },
  fs: {
    stat: async (file: string) => {
      const found = fs.statSync(file);
      return {
        kind: found.isFile() ? "file" : found.isDirectory() ? "dir" : "other",
        mtimeMs: found.mtimeMs,
      };
    },
    read: async (file: string) => fs.readFileSync(file, "utf8"),
  },
  process: {
    run: async (argv: string[], init: { cwd: string; env?: Record<string, string> }) => {
      const done = spawnSync(argv[0]!, argv.slice(1), {
        cwd: init.cwd,
        env: { ...process.env, ...init.env },
        encoding: "utf8",
      });
      if (done.error) throw done.error;
      return {
        exitCode: done.status ?? 1,
        stdout: done.stdout,
        stderr: done.stderr,
      };
    },
  },
};
const result = { result: "ok", text: "written" };
unformatted(`${repo}/mod.tf`);
await check("register.ts: formats the file and passes the result", async () => {
  assert.equal(
    await modHook?.(stub$, { tool: "Write", file_path: `${repo}/mod.tf` }, async () => result),
    result,
  );
  assert.equal(read(`${repo}/mod.tf`), FORMATTED);
});
await check("register.ts: adds the amend hint as context", async () => {
  const done = (await modHook?.(
    stub$,
    { tool: "Bash", command: `touch mod-commit.tf && git commit -am mod` },
    // The call itself writes and commits the file.
    async () => {
      unformatted(`${repo}/mod-commit.tf`);
      git(repo, "add", "-A");
      git(repo, "commit", "-qm", "mod");
      return result;
    },
  )) as { text: string; context: string[] };
  assert.equal(done.text, "written");
  assert.match(done.context[0] ?? "", /mod-commit\.tf/);
});
await check("register.ts: leaves a file that changed before the Bash call", async () => {
  stale(`${repo}/mod-stale.tf`);
  await modHook?.(stub$, { tool: "Bash", command: "echo x" }, async () => result);
  assert.equal(read(`${repo}/mod-stale.tf`), RAW);
});
await check("register.ts: passes a deny through", async () => {
  const denied = { deny: "no" };
  assert.equal(await modHook?.(stub$, { tool: "Bash", command: "x" }, async () => denied), denied);
});

// --- Code mode: deferred.ts, through the mod and command.ts ---

/** A call of the mod inside a REPL block; the call writes `file` unformatted. */
const inBlock = (file: string, extra: object = {}) =>
  modHook?.(
    stub$,
    { tool: "Write", file_path: file, tool_use_id: "repl_1", ...extra },
    async () => {
      unformatted(file);
      return result;
    },
  );
/**
 * A formatter that is a mise shim finds its tools and its trust state under $HOME, so it fails
 * with the fixture HOME. These keep mise on the folders of the real home.
 */
const realMise = Object.fromEntries(
  (
    [
      ["MISE_DATA_DIR", ".local/share/mise"],
      ["MISE_STATE_DIR", ".local/state/mise"],
      ["MISE_CONFIG_DIR", ".config/mise"],
    ] as const
  ).map(([name, dir]) => [name, process.env[name] ?? path.join(os.homedir(), dir)]),
);
/** The PostToolUse REPL command hook at the end of a block. */
const blockEnd = (extra: object = {}) =>
  hookRun(
    { cwd: repo, hook_event_name: "PostToolUse", tool_name: "REPL", session_id: "s1", ...extra },
    { HOME: home, ...realMise },
  );
const turnEnd = (agentId?: string) =>
  modHooks.get("turn.complete")?.(stub$, { agentId }, async () => ({ text: "" }));

await check("deferred: a REPL block call waits for the block end", async () => {
  await inBlock(`${repo}/block.tf`);
  assert.equal(read(`${repo}/block.tf`), RAW);
  const ran = blockEnd();
  assert.equal(ran.stdout + ran.stderr, "");
  assert.equal(read(`${repo}/block.tf`), FORMATTED);
  assert.deepEqual(fs.readdirSync(`${home}/.cache/format-code/s1`), []);
});
await check("deferred: the block end of an agent formats only its own calls", async () => {
  await inBlock(`${repo}/agent.tf`, { agentId: "a1" });
  blockEnd();
  assert.equal(read(`${repo}/agent.tf`), RAW);
  blockEnd({ agent_id: "a1" });
  assert.equal(read(`${repo}/agent.tf`), FORMATTED);
});
await check("deferred: a turn end formats only the calls of its own agent", async () => {
  await inBlock(`${repo}/left.tf`, { agentId: "a2" });
  await inBlock(`${repo}/main.tf`);
  await turnEnd("a1");
  assert.deepEqual([read(`${repo}/main.tf`), read(`${repo}/left.tf`)], [RAW, RAW]);
  await turnEnd();
  assert.deepEqual([read(`${repo}/main.tf`), read(`${repo}/left.tf`)], [FORMATTED, RAW]);
  await turnEnd("a2");
  assert.equal(read(`${repo}/left.tf`), FORMATTED);
});
await check("deferred: the session end formats what is left and removes the folder", async () => {
  await inBlock(`${repo}/end.tf`);
  await modHooks.get("session.end")?.(stub$, {}, async () => ({}));
  assert.equal(read(`${repo}/end.tf`), FORMATTED);
  assert.equal(fs.existsSync(`${home}/.cache/format-code/s1`), false);
});
await check("deferred: the session start removes empty folders older than one day", async () => {
  const [old, fresh, full] = ["old", "fresh", "full"].map(
    (id) => `${home}/.cache/format-code/${id}`,
  );
  for (const dir of [old!, fresh!, full!]) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${full}/main.jsonl`, "");
  const twoDaysAgo = new Date(Date.now() - 2 * 24 * 3600 * 1000);
  for (const dir of [old!, full!]) fs.utimesSync(dir, twoDaysAgo, twoDaysAgo);
  await modHooks.get("session.start")?.(stub$, {}, async () => ({}));
  assert.deepEqual(
    [old!, fresh!, full!].map((dir) => fs.existsSync(dir)),
    [false, true, true],
  );
});

finish();
