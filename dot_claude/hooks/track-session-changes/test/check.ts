/**
 * Self-check for ../core.ts and its adapters. The parsers run in-process.
 * command.ts runs as a child process with a scratch HOME, around file changes
 * in scratch git repos, as an agent runs it. The mod and pi.ts run with stubs
 * over the real files.
 *
 * Run: node test/check.ts, from the hook directory. TRACK_HOOK runs the
 * command.ts cases against another command hook, such as the old hook.ts.
 */

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
// The unit cases of the agent parsers run first; a failed assert stops the run.
import { hunk } from "./claude.ts";
import "./codex.ts";
import {
  BASH_PATHS,
  beginCall,
  changedLine,
  commandDirs,
  headerPath,
  hunkLine,
  prune,
} from "../core.ts";
import { register } from "../hooks/register.ts";
import { nodeIo } from "../io.ts";
import ompExtension, { editFiles } from "../omp.ts";
import extension, { piTools } from "../pi.ts";
import { report } from "../report.ts";

let checks = 0;
async function check(what: string, run: () => unknown): Promise<void> {
  checks += 1;
  try {
    await run();
  } catch (error) {
    console.error(`FAIL ${what}\n  ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}

// ── Parsers ───────────────────────────────────────────────────────────────────

await check("pi write: the first line that differs, none when equal", () => {
  assert.equal(changedLine("a\nb\nc\n", "a\nB\nc\n"), 2);
  assert.equal(changedLine("a\nb\n", "a\nb\nc\n"), 3);
  assert.equal(changedLine("a\nb\nc\n", "a\nb\n"), 3);
  assert.equal(changedLine("", "x\n"), 1);
  assert.equal(changedLine("a\n", "a\n"), undefined);
});

await check("-U0 hunk: the new start, or the line after a pure deletion", () => {
  assert.equal(hunkLine("@@ -3 +3 @@"), 3);
  assert.equal(hunkLine("@@ -4,0 +5,2 @@ context"), 5);
  assert.equal(hunkLine("@@ -5,2 +4,0 @@"), 5);
  assert.equal(hunkLine("@@ -0,0 +1,3 @@"), 1);
});

await check("diff header: plain, with spaces, and C-quoted", () => {
  assert.equal(headerPath("diff --git a/dir/x.txt b/dir/x.txt"), "dir/x.txt");
  assert.equal(headerPath("diff --git a/a b/c.txt b/a b/c.txt"), "a b/c.txt");
  assert.equal(
    headerPath('diff --git "a/t\\tab\\"q\\303\\251" "b/t\\tab\\"q\\303\\251"'),
    't\tab"qé',
  );
  assert.equal(headerPath('diff --git "a/\\\\😀.txt" "b/\\\\😀.txt"'), "\\😀.txt");
});

await check("Bash folders: cd and git -C by default, more words per setting", () => {
  const command = [
    "cd ~/a && cp x ../b/y; git -C '/c d' status",
    "echo cd /no; pushd sub >/dev/null",
    'sed -i "s|a|b|" /e/f.txt --out=$HOME/g/ h/i "$X/j" https://k/l /m/*.txt',
  ].join("\n");
  const dirs = (setting?: string) => commandDirs(command, "/w", "/home", setting);
  assert.deepEqual(dirs(), ["/home/a", "/c d", "/home/a/sub"]);
  assert.deepEqual(dirs("unknown"), dirs());
  assert.deepEqual(dirs("off"), []);
  const absolute = ["/home/a", "/c d", "/", "/home/a/sub", "/dev", "/e", "/home/g", "/m"];
  assert.deepEqual(dirs("absolute"), absolute);
  const all = ["/home/a", "/home/b", ...absolute.slice(1, -1), "/home/a/sub/h", "/m"];
  assert.deepEqual(dirs("all"), all);
  assert.deepEqual(commandDirs(undefined, "/w", "/home", "all"), []);
});

await check("Bash folders: the source of a chezmoi command that writes there", () => {
  const dirs = (command: string, setting?: string) => commandDirs(command, "/w", "/home", setting);
  const source = "/home/.local/share/chezmoi";
  assert.deepEqual(dirs("chezmoi add ~/.a/b.toml"), [source]);
  assert.deepEqual(dirs("chezmoi add ~/.a/b.toml", "off"), []);
  assert.deepEqual(dirs("chezmoi diff; chezmoi apply ~/.a && echo add"), []);
  assert.deepEqual(dirs("cd ~/a && chezmoi --source . re-add"), ["/home/a"]);
  assert.deepEqual(dirs("chezmoi add -S /s x; chezmoi forget --source=~/t x"), ["/s", "/home/t"]);
  assert.deepEqual(dirs('chezmoi --source "$S" add x'), []);
  assert.deepEqual(dirs("chezmoi -S/s push; chezmoi -S=/t edit-config-template"), ["/s", "/t"]);
  assert.deepEqual(dirs('chezmoi --source="/a b" add x'), ["/a b"]);
  assert.deepEqual(dirs("chezmoi git -- log -Sfoo"), [source]);
});

// ── Hook runs ─────────────────────────────────────────────────────────────────

const hook = process.env.TRACK_HOOK ?? path.join(import.meta.dirname, "..", "command.ts");
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "track-session-changes-")));
process.on("exit", () => fs.rmSync(tmp, { recursive: true, force: true }));
const home = path.join(tmp, "home");
const logOf = (session: string, agent = "claude") =>
  path.join(home, ".local/state/agent-changes", agent, `${session}.tsv`);
const stateOf = (session: string, agent = "claude") =>
  path.join(home, ".cache/track-session-changes", agent, session);

function sh(cwd: string, command: string) {
  execFileSync("bash", ["-c", command], { cwd, stdio: "ignore" });
}
function repo(name: string, files: Record<string, string>): string {
  const dir = path.join(tmp, name);
  fs.mkdirSync(dir, { recursive: true });
  for (const [file, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, file), text);
  // With maintenance.auto on, the commit starts a background maintenance run
  // whose maintenance.lock in .git/objects can change the object count.
  sh(
    dir,
    "git init -q . && git add -A && git -c user.name=t -c user.email=t@t -c maintenance.auto=false commit -q --no-verify --allow-empty -m init",
  );
  return dir;
}

function fire(payload: Record<string, unknown>, agent = "claude") {
  execFileSync("node", [hook, agent], {
    input: JSON.stringify(payload),
    env: { ...process.env, HOME: home },
  });
}
let ids = 0;
/** One Bash call, or `opts.tool`: PreToolUse, the change, then the end event. */
function bash(
  cwd: string,
  change: () => void,
  opts: { session?: string; end?: string; agent?: string } & {
    tool?: string;
    input?: Record<string, unknown>;
  } = {},
) {
  const base = {
    session_id: opts.session ?? "s1",
    tool_use_id: `t${++ids}`,
    tool_name: opts.tool ?? "Bash",
    tool_input: opts.input,
    cwd,
  };
  fire({ ...base, hook_event_name: "PreToolUse" }, opts.agent);
  change();
  fire({ ...base, hook_event_name: opts.end ?? "PostToolUse" }, opts.agent);
}
/** One Codex apply_patch call of `command`. */
const applyPatch = (session: string, cwd: string, command: string, change: () => void) =>
  bash(cwd, change, {
    session,
    agent: "codex",
    tool: "apply_patch",
    input: { command },
  });
/** The PostToolUse of a tool that names its file, such as Edit or Write. */
const post = (
  session: string,
  tool: string,
  cwd: string,
  input: Record<string, unknown>,
  response: unknown,
) =>
  fire({
    session_id: session,
    tool_use_id: `x${++ids}`,
    hook_event_name: "PostToolUse",
    tool_name: tool,
    cwd,
    tool_input: input,
    tool_response: response,
  });
/** A Write that creates `file`. */
const create = (session: string, cwd: string, file: string) =>
  post(
    session,
    "Write",
    cwd,
    { file_path: file },
    {
      type: "create",
      filePath: file,
      structuredPatch: [],
    },
  );
/**
 * The log lines after the last `clear`. The log must stay, because the hook
 * reads the touched repos from it.
 */
const marks = new Map<string, number>();
function rows(session = "s1", agent = "claude"): string[] {
  if (!fs.existsSync(logOf(session, agent))) return [];
  const text = fs.readFileSync(logOf(session, agent), "utf8");
  return text
    .split("\n")
    .slice(0, -1)
    .slice(marks.get(logOf(session, agent)));
}
/** The log lines after the last `clear`, without the time and blob fields. */
const logged = (session = "s1", agent = "claude") =>
  rows(session, agent).map((line) => line.split("\t").slice(2, 7).join("\t"));
/** The before and after blob IDs of the log lines after the last `clear`. */
const blobs = (session = "s1", agent = "claude") =>
  rows(session, agent).map((line) => line.split("\t").slice(7));
const clear = (session = "s1") =>
  marks.set(logOf(session), (marks.get(logOf(session)) ?? 0) + rows(session).length);
const lines = (n: number) => Array.from({ length: n }, (_, i) => `l${i + 1}\n`).join("");

const r1 = repo("r1", { "tracked.txt": lines(10), "gone.txt": "b\n" });
const objectCount = () =>
  fs
    .readdirSync(path.join(r1, ".git/objects"), {
      recursive: true,
      withFileTypes: true,
    })
    .filter((entry) => entry.isFile()).length;
const repoObjects = objectCount();

await check("Bash: add, modify with its line, delete", () => {
  bash(r1, () => sh(r1, "perl -i -pe 's/^l7$/x/' tracked.txt; echo n >new.txt; rm gone.txt"));
  const row = (status: string, file: string, line: string) =>
    `Bash\t${status}\t${r1}\t${r1}/${file}\t${line}`;
  assert.deepEqual(
    logged().sort(),
    [row("A", "new.txt", "1"), row("D", "gone.txt", ""), row("M", "tracked.txt", "7")].sort(),
  );
});

await check("Bash: a second change to an already modified file", () => {
  clear();
  bash(r1, () => sh(r1, "perl -i -pe 's/^l2$/y/' tracked.txt"));
  assert.deepEqual(logged(), [`Bash\tM\t${r1}\t${r1}/tracked.txt\t2`]);
});

await check("Bash: a pure deletion gives the line after it", () => {
  clear();
  bash(r1, () => sh(r1, "perl -i -ne 'print unless /^l4$/' tracked.txt"));
  assert.deepEqual(logged(), [`Bash\tM\t${r1}\t${r1}/tracked.txt\t4`]);
});

await check("Bash: chezmoi add from another repo logs the file in the chezmoi source", () => {
  const source = repo("home/.local/share/chezmoi", { "a.txt": "a\n" });
  bash(r1, () => sh(source, "echo n >dot_new"), {
    session: "scz",
    input: { command: "chezmoi add ~/.new" },
  });
  assert.deepEqual(logged("scz"), [`Bash\tA\t${source}\t${source}/dot_new\t1`]);
});

await check("Bash: no change, no line", () => {
  clear();
  bash(r1, () => {});
  assert.deepEqual(logged(), []);
});

await check("Bash: a failed call still counts", () => {
  bash(r1, () => sh(r1, "echo w >>new.txt"), { end: "PostToolUseFailure" });
  assert.deepEqual(logged(), [`Bash\tM\t${r1}\t${r1}/new.txt\t2`]);
});

await check("Bash: over 1000 new files, a new folder gives one line, a nested repo none", () => {
  const rb = repo("rbig", { "a.txt": "a\n" });
  sh(
    rb,
    "mkdir sub && git -C sub init -q && git -C sub -c user.name=t -c user.email=t@t commit -q --allow-empty -m i",
  );
  bash(
    rb,
    () =>
      sh(
        rb,
        "mkdir -p deps/x && for i in $(seq 1 1001); do echo $i >deps/x/f$i; done; echo n >top.txt",
      ),
    { session: "sbig" },
  );
  assert.deepEqual(logged("sbig").sort(), [
    `Bash\tA\t${rb}\t${rb}/deps\t`,
    `Bash\tA\t${rb}\t${rb}/top.txt\t1`,
  ]);
  const folder = rows("sbig").find((line) => line.split("\t")[5] === `${rb}/deps`)!;
  assert.deepEqual(folder.split("\t").slice(7), ["", ""]);
});

await check("the repo objects stay untouched, and no pending call is left", () => {
  assert.equal(objectCount(), repoObjects);
  assert.deepEqual(fs.readdirSync(path.join(stateOf("s1"), "pending")), []);
  assert.deepEqual(fs.readdirSync(path.join(stateOf("s1"), "calls")), []);
});

await check("the log line has the call window in UTC with milliseconds", () => {
  const [start = "", end = ""] = fs.readFileSync(logOf("s1"), "utf8").split("\t");
  assert.match(start, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
  assert.ok(start <= end);
});

await check("parallel calls both log, and share one index", () => {
  clear();
  const base = { session_id: "s1", tool_name: "Bash", cwd: r1 };
  fire({ ...base, tool_use_id: "p1", hook_event_name: "PreToolUse" });
  fire({ ...base, tool_use_id: "p2", hook_event_name: "PreToolUse" });
  sh(r1, "echo q >>tracked.txt");
  fire({ ...base, tool_use_id: "p1", hook_event_name: "PostToolUse" });
  fire({ ...base, tool_use_id: "p2", hook_event_name: "PostToolUse" });
  assert.equal(logged().length, 2);
  assert.equal(fs.readdirSync(path.join(stateOf("s1"), "index")).length, 1);
});

await check("overlapping calls: each logs the changes of its own window", () => {
  const base = { tool_name: "Bash", cwd: r1 };
  const ov = (session: string, id: string, event: string) =>
    fire({
      ...base,
      session_id: session,
      tool_use_id: id,
      hook_event_name: event,
    });
  ov("oa", "a1", "PreToolUse");
  sh(r1, "echo x >x.txt");
  ov("ob", "b1", "PreToolUse");
  sh(r1, "echo y >y.txt; echo a >>new.txt");
  ov("oa", "a1", "PostToolUse");
  ov("ob", "b1", "PostToolUse");
  const files = (session: string) =>
    logged(session)
      .map((line) => path.basename(line.split("\t")[3]!))
      .sort();
  assert.deepEqual(files("oa"), ["new.txt", "x.txt", "y.txt"]);
  assert.deepEqual(files("ob"), ["new.txt", "y.txt"]);
});

await check("a cached repo gives way to a repo made in a directory below it", () => {
  const sub = path.join(r1, "nested");
  fs.mkdirSync(sub);
  bash(sub, () => sh(sub, "echo 1 >one.txt"), { session: "s6" });
  sh(sub, "git init -q .");
  bash(sub, () => sh(sub, "echo 2 >two.txt"), { session: "s6" });
  assert.deepEqual(logged("s6"), [
    `Bash\tA\t${r1}\t${sub}/one.txt\t1`,
    `Bash\tA\t${sub}\t${sub}/two.txt\t1`,
  ]);
  fs.rmSync(sub, { recursive: true });
});

const rc = repo("rc", { "a.txt": lines(3) });
const commit =
  "git -c user.name=t -c user.email=t@t -c maintenance.auto=false commit -q --no-verify";
const headOf = (dir: string) =>
  execFileSync("git", ["-C", dir, "rev-parse", "HEAD"]).toString().trim();

await check("Bash: a commit gives a C line with HEAD before and after", () => {
  const old = headOf(rc);
  bash(rc, () => sh(rc, `echo b >>a.txt && git add a.txt && ${commit} -m b`), { session: "sc" });
  assert.deepEqual(logged("sc"), [`Bash\tM\t${rc}\t${rc}/a.txt\t4`, `Bash\tC\t${rc}\t\t`]);
  assert.deepEqual(blobs("sc").at(-1), [old, headOf(rc)]);
});

await check("C: none for a commit between calls, or a HEAD that only detaches", () => {
  const at = rows("sc").length;
  sh(rc, `echo c >>a.txt && git add a.txt && ${commit} -m c`);
  bash(rc, () => sh(rc, "git checkout -q --detach"), { session: "sc" });
  assert.equal(rows("sc").length, at);
});

await check("C: a detached HEAD, a packed ref, and the first commit of a repo", () => {
  const ids = () => blobs("sc").filter((_, i) => logged("sc")[i]?.startsWith("Bash\tC"));
  const old = headOf(rc);
  bash(rc, () => sh(rc, `${commit} --allow-empty -m d`), { session: "sc" });
  assert.deepEqual(ids().at(-1), [old, headOf(rc)]);
  sh(rc, "git checkout -q - && git pack-refs --all");
  // The loose ref is gone, so the hook reads HEAD from packed-refs.
  const branch = execFileSync("git", ["-C", rc, "symbolic-ref", "HEAD"]).toString().trim();
  assert.ok(!fs.existsSync(path.join(rc, ".git", branch)));
  const packed = headOf(rc);
  bash(rc, () => sh(rc, `${commit} --allow-empty -m e`), { session: "sc" });
  assert.deepEqual(ids().at(-1), [packed, headOf(rc)]);
  const fresh = path.join(tmp, "rc-new");
  fs.mkdirSync(fresh);
  sh(fresh, "git init -q .");
  bash(fresh, () => sh(fresh, `${commit} --allow-empty -m first`), { session: "sc" });
  assert.deepEqual(ids().at(-1), ["", headOf(fresh)]);
});

const r2 = repo("r2", { "a.txt": lines(5) });
// r3 is a repo that the session never changed.
repo("r3", { "a.txt": lines(5) });

await check("Edit: line from structuredPatch, start from duration_ms", () => {
  clear();
  sh(r2, "perl -i -pe 's/^l3$/THREE/' a.txt");
  const patch = [hunk(1, 1, [" l1", " l2", "-l3", "+THREE", " l4", " l5"])];
  fire({
    session_id: "s1",
    tool_use_id: "e1",
    hook_event_name: "PostToolUse",
    tool_name: "Edit",
    cwd: r1,
    duration_ms: 1500,
    tool_input: { file_path: `${r2}/a.txt` },
    tool_response: { filePath: `${r2}/a.txt`, structuredPatch: patch },
  });
  assert.deepEqual(logged(), [`Edit\tM\t${r2}\t${r2}/a.txt\t3`]);
  const [start = "", end = ""] = rows()[0]!.split("\t");
  assert.equal(Date.parse(end) - Date.parse(start), 1500);
  // The next tool call in r2 finds the repo with no rev-parse.
  const cache = fs.readFileSync(path.join(stateOf("s1"), "repos.json"), "utf8");
  assert.equal(JSON.parse(cache)[r2]?.top, r2);
});

await check("Bash: snapshots the repos the session changed, not other repos", () => {
  clear();
  bash(r1, () => sh(tmp, "echo z >>r2/a.txt; echo z >>r3/a.txt"));
  assert.deepEqual(logged(), [`Bash\tM\t${r2}\t${r2}/a.txt\t6`]);
});

await check("Write: create outside a repo, and a failed Edit logs nothing", () => {
  clear();
  const file = path.join(tmp, "plain", "b.txt");
  create("s1", r1, file);
  const error = "Error: String to replace not found";
  post("s1", "Edit", r1, { file_path: file }, error);
  assert.deepEqual(logged(), [`Write\tA\t\t${file}\t1`]);
});

await check("NotebookEdit: the first changed line of the file text", () => {
  clear();
  const file = `${r2}/n.ipynb`;
  // The payload shape of a probe on 2026-10-14. A failed call sends no event.
  const input = { notebook_path: file, cell_id: "c1", new_source: "x" };
  post("s1", "NotebookEdit", r1, input, {
    error: "",
    notebook_path: file,
    original_file: '{\n "cells": [\n  "a"\n ]\n}\n',
    updated_file: '{\n "cells": [\n  "x"\n ]\n}\n',
  });
  const error = { error: "Cell not found", notebook_path: file };
  post("s1", "NotebookEdit", r1, input, error);
  assert.deepEqual(logged(), [`NotebookEdit\tM\t${r2}\t${file}\t3`]);
});

await check("Codex apply_patch: files from the patch, lines from the snapshot", () => {
  const cx = repo("cx", { "u.txt": lines(6), "d.txt": "d\n" });
  const outside = path.join(tmp, "plain", "o.txt");
  const command = [
    "*** Begin Patch",
    "*** Update File: u.txt",
    "@@",
    "-l4",
    "+four",
    "*** Add File: sub/n.txt",
    "+n",
    "*** Delete File: d.txt",
    `*** Add File: ${outside}`,
    "+o",
    "*** End Patch",
  ].join("\n");
  applyPatch("c1", cx, command, () =>
    sh(
      cx,
      `perl -i -pe 's/^l4$/four/' u.txt; mkdir sub; echo n >sub/n.txt; rm d.txt; echo o >${outside}; echo s >stray.txt`,
    ),
  );
  assert.deepEqual(logged("c1", "codex"), [
    `apply_patch\tM\t${cx}\t${cx}/u.txt\t4`,
    `apply_patch\tA\t${cx}\t${cx}/sub/n.txt\t1`,
    `apply_patch\tD\t${cx}\t${cx}/d.txt\t`,
    `apply_patch\tA\t\t${outside}\t1`,
  ]);
});

await check("a symlinked cwd keeps the link in the path", () => {
  clear();
  fs.symlinkSync(r1, path.join(tmp, "link"));
  bash(path.join(tmp, "link"), () => sh(r1, "echo s >>tracked.txt"), {
    session: "s2",
  });
  assert.deepEqual(logged("s2"), [`Bash\tM\t${tmp}/link\t${tmp}/link/tracked.txt\t11`]);
});

await check("a repo with two names gets one snapshot", () => {
  // The log of s2 names the repo through the link, and cwd is the real path.
  bash(r1, () => sh(r1, "echo t >>tracked.txt"), { session: "s2" });
  assert.deepEqual(logged("s2").slice(1), [`Bash\tM\t${r1}\t${r1}/tracked.txt\t12`]);
});

await check("a repo without commits", () => {
  const empty = path.join(tmp, "empty");
  fs.mkdirSync(empty);
  sh(empty, "git init -q .");
  bash(empty, () => sh(empty, "echo e >e.txt"), { session: "s3" });
  assert.deepEqual(logged("s3"), [`Bash\tA\t${empty}\t${empty}/e.txt\t1`]);
});

await check("outside a repo, with no touched repo, only the cached miss and no log", () => {
  const plain = path.join(tmp, "plain");
  bash(plain, () => {}, { session: "s4" });
  assert.deepEqual(fs.readdirSync(stateOf("s4")), ["repos.json"]);
  const cache = fs.readFileSync(path.join(stateOf("s4"), "repos.json"), "utf8");
  assert.deepEqual(JSON.parse(cache), { [plain]: null });
  assert.equal(fs.existsSync(logOf("s4")), false);
});

await check("a cached miss gives way to a git init", () => {
  const later = path.join(tmp, "later");
  fs.mkdirSync(later);
  bash(later, () => {}, { session: "s7" });
  sh(later, "git init -q .");
  bash(later, () => sh(later, "echo n >n.txt"), { session: "s7" });
  assert.deepEqual(logged("s7"), [`Bash\tA\t${later}\t${later}/n.txt\t1`]);
});

// r4 is a repo that a session changes only through a cd in a Bash command.
const r4 = repo("r4", { "a.txt": lines(2) });
const cdWrite = { command: `cd ${r4} && echo z >>a.txt` };
/** The log line of the last cdWrite, which appended the last line of r4/a.txt. */
const cdRow = (tool: string) =>
  `${tool}\tM\t${r4}\t${r4}/a.txt\t${fs.readFileSync(`${r4}/a.txt`, "utf8").split("\n").length - 1}`;

await check("Bash: snapshots the repo of a cd in the command, off by the setting", () => {
  bash(r1, () => sh(r4, "echo z >>a.txt"), { session: "s8", input: cdWrite });
  assert.deepEqual(logged("s8"), [cdRow("Bash")]);
  process.env[BASH_PATHS] = "off";
  try {
    bash(r1, () => sh(r4, "echo z >>a.txt"), { session: "s9", input: cdWrite });
  } finally {
    delete process.env[BASH_PATHS];
  }
  assert.deepEqual(logged("s9"), []);
});

await check("a cwd behind a link to a folder in a repo: the top of that repo", () => {
  const ri = repo("ri", { "a.txt": lines(2) });
  fs.mkdirSync(path.join(ri, "sub"));
  const parent = path.join(tmp, "parent");
  fs.mkdirSync(parent);
  const inner = path.join(parent, "inner");
  fs.symlinkSync(path.join(ri, "sub"), inner);
  // The link hides the path from the folder to the top, so the log names the real path.
  bash(inner, () => sh(inner, "echo n >n.txt"), { session: "si" });
  create("si", inner, path.join(inner, "n.txt"));
  assert.deepEqual(logged("si"), [
    `Bash\tA\t${ri}\t${ri}/sub/n.txt\t1`,
    `Write\tA\t${ri}\t${ri}/sub/n.txt\t1`,
  ]);
});

await check("a file in .git or in a bare repo has no work tree, so no repo", () => {
  const rg = repo("rg", {});
  sh(
    rg,
    "git init -q --bare bare.git; mkdir -p .git/hooks; echo x >.git/hooks/h; echo x >bare.git/x",
  );
  create("sg", rg, `${rg}/.git/hooks/h`);
  create("sg", rg, `${rg}/bare.git/x`);
  assert.deepEqual(logged("sg"), [
    `Write\tA\t\t${rg}/.git/hooks/h\t1`,
    `Write\tA\t\t${rg}/bare.git/x\t1`,
  ]);
});

await check("a path with a tab or a newline gives no log line, the other files do", () => {
  const rw = repo("rw", {});
  bash(
    rw,
    () => {
      for (const name of ["a\tb.txt", "a\nb.txt", "ok.txt"])
        fs.writeFileSync(path.join(rw, name), "x\n");
    },
    { session: "sw" },
  );
  assert.deepEqual(logged("sw"), [`Bash\tA\t${rw}\t${rw}/ok.txt\t1`]);
});

await check("Bash: a path that git cannot add does not stop the snapshot of the repo", () => {
  const rn = repo("rn", { "a.txt": lines(2), "locked.txt": "l\n" });
  // A nested repo with no commit, and two files that git cannot read.
  sh(
    rn,
    "git init -q nested; echo s >secret.txt; echo m >>locked.txt; chmod 000 secret.txt locked.txt",
  );
  bash(rn, () => sh(rn, "echo z >>a.txt"), { session: "sn" });
  assert.deepEqual(logged("sn"), [`Bash\tM\t${rn}\t${rn}/a.txt\t3`]);
  sh(rn, "chmod 644 secret.txt locked.txt");
});

await check(
  "Bash: a snapshot keeps only the paths that git cannot add, not the staged ones",
  async () => {
    const rq = repo("rq", {});
    sh(rq, "git init -q nested; echo a >a.txt; echo b >b.txt; echo s >s.txt; chmod 000 s.txt");
    const pending = await beginCall(nodeIo(), { home, agent: "claude", session: "sq" }, rq);
    assert.deepEqual(pending?.repos[0]?.skipped, ["? nested/", "? s.txt"]);
    sh(rq, "chmod 644 s.txt");
  },
);

await check("Bash: a repo path with a colon", () => {
  const colon = repo("co:lon", { "a.txt": lines(2) });
  bash(colon, () => sh(colon, "echo z >>a.txt"), { session: "sco" });
  assert.deepEqual(logged("sco"), [`Bash\tM\t${colon}\t${colon}/a.txt\t3`]);
});

await check("a session id with a slash writes nothing", () => {
  bash(r1, () => sh(r1, "echo t >>tracked.txt"), { session: "../evil" });
  assert.equal(fs.existsSync(path.join(home, ".local/state/agent-changes/evil.tsv")), false);
  assert.equal(fs.existsSync(path.join(home, ".cache/track-session-changes/evil")), false);
});

// ── Blobs ─────────────────────────────────────────────────────────────────────

const objectsOf = (session: string, agent = "claude") =>
  path.join(home, ".local/state/agent-changes", agent, session, "objects");
/** The git blob ID of `text`. */
const blobId = (text: string) =>
  execFileSync("git", ["hash-object", "--stdin"], { input: text }).toString().trim();
/** The text of blob `id`, from the objects of `session` and of `repo`. */
const blobText = (id: string, session: string, repo: string) =>
  execFileSync("git", ["--git-dir", path.join(repo, ".git"), "cat-file", "-p", id], {
    env: {
      ...process.env,
      GIT_OBJECT_DIRECTORY: objectsOf(session),
      GIT_ALTERNATE_OBJECT_DIRECTORIES: path.join(repo, ".git", "objects"),
    },
  }).toString();

await check("Write outside a repo: the blob through the bare repo", () => {
  const file = path.join(tmp, "plain", "w.txt");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, "loose\n");
  create("b0", r1, file);
  assert.deepEqual(blobs("b0"), [["", blobId("loose\n")]]);
  assert.equal(blobText(blobId("loose\n"), "b0", r1), "loose\n");
});

await check("Write outside a repo: a bare repo that an init left half made", () => {
  // A parallel call sees the folder before its git init has made the repo.
  fs.mkdirSync(path.join(stateOf("b8"), "blobs.git"), { recursive: true });
  const file = path.join(tmp, "plain", "w.txt");
  create("b8", r1, file);
  assert.deepEqual(blobs("b8"), [["", blobId("loose\n")]]);
});

/** Opens `pipe` for a write and closes it, so that a process that waits to read it ends. */
const freePipe = (pipe: string) => {
  try {
    fs.closeSync(fs.openSync(pipe, fs.constants.O_WRONLY | fs.constants.O_NONBLOCK));
  } catch {
    // No process waits for it.
  }
};

/** The end of a REPL block that ran `ms` long, as the PostToolUse REPL command hook sees it. */
const blockEnd = (session: string, cwd: string, ms: number) =>
  fire({
    session_id: session,
    tool_use_id: `r${++ids}`,
    hook_event_name: "PostToolUse",
    tool_name: "REPL",
    cwd,
    duration_ms: ms,
  });

await check("REPL end: a link from Bash has no format, a file edited through a link has", () => {
  const rx = repo("rx", { "a.txt": "a\n" });
  sh(rx, "ln -s a.txt old-link");
  bash(rx, () => sh(rx, "mkfifo ../rx-pipe; ln -s a.txt new-link; ln -s ../rx-pipe to-pipe"), {
    session: "f2",
  });
  create("f2", rx, `${rx}/old-link`);
  fs.writeFileSync(path.join(rx, "a.txt"), "A\n");
  const ran = spawnSync("node", [hook, "claude"], {
    input: JSON.stringify({
      session_id: "f2",
      hook_event_name: "PostToolUse",
      tool_name: "REPL",
      cwd: rx,
      duration_ms: 60_000,
    }),
    env: { ...process.env, HOME: home },
    timeout: 10_000,
    killSignal: "SIGKILL",
  });
  freePipe(path.join(tmp, "rx-pipe"));
  assert.equal(ran.signal, null, "the hook hangs");
  assert.deepEqual(
    logged("f2").filter((line) => line.startsWith("Format")),
    [`Format\tM\t${rx}\t${rx}/old-link\t1`],
  );
});

await check("REPL end: logs the format after the block as one Format line", () => {
  const rf = repo("rf", {});
  const file = `${rf}/f.ts`;
  fs.writeFileSync(file, "const  a = 1\n");
  create("f1", rf, file);
  // The format at the end of the block, after the Write logged its text.
  fs.writeFileSync(file, "const a = 1;\n");
  blockEnd("f1", rf, 60_000);
  assert.deepEqual(logged("f1"), [`Write\tA\t${rf}\t${file}\t1`, `Format\tM\t${rf}\t${file}\t1`]);
  // The before blob of the format is the after blob of the Write, so the two lines join.
  assert.deepEqual(blobs("f1"), [
    ["", blobId("const  a = 1\n")],
    [blobId("const  a = 1\n"), blobId("const a = 1;\n")],
  ]);
  assert.equal(blobText(blobId("const a = 1;\n"), "f1", rf), "const a = 1;\n");
  // No new change, or a change to a file logged before the block: no line.
  blockEnd("f1", rf, 60_000);
  fs.writeFileSync(file, "const b = 1;\n");
  blockEnd("f1", rf, 0);
  assert.equal(logged("f1").length, 2);
});

await check("Bash: the blobs before and after each file, readable", () => {
  const rb = repo("rb", { "m.txt": "one\n", "d.txt": "gone\n" });
  bash(rb, () => sh(rb, "echo two >m.txt; echo new >n.txt; rm d.txt"), {
    session: "b1",
  });
  const by = new Map(
    rows("b1").map((line) => {
      const fields = line.split("\t");
      return [path.basename(fields[5]!), fields.slice(7)];
    }),
  );
  assert.deepEqual(by.get("m.txt"), [blobId("one\n"), blobId("two\n")]);
  assert.deepEqual(by.get("n.txt"), ["", blobId("new\n")]);
  assert.deepEqual(by.get("d.txt"), [blobId("gone\n"), ""]);
  // The before blob is in the repo, the after blob in the session objects.
  assert.equal(blobText(blobId("one\n"), "b1", rb), "one\n");
  assert.equal(blobText(blobId("two\n"), "b1", rb), "two\n");
  // A second call: its before blob is the after blob of the first.
  bash(rb, () => sh(rb, "echo three >m.txt"), { session: "b1" });
  assert.deepEqual(blobs("b1").at(-1), [blobId("two\n"), blobId("three\n")]);
});

await check("Bash: a file git cannot read keeps the blobs of the others", () => {
  const ru = repo("ru", {});
  bash(ru, () => sh(ru, "echo a >a.txt; chmod 000 a.txt; echo b >b.txt; echo c >c.txt"), {
    session: "b7",
  });
  assert.deepEqual(blobs("b7"), [
    ["", ""],
    ["", blobId("b\n")],
    ["", blobId("c\n")],
  ]);
  fs.chmodSync(path.join(ru, "a.txt"), 0o644);
});

await check("Bash: a new link gives the blob of git, and a named pipe does not hang", () => {
  const rl = repo("rl", { "was.txt": "w\n", "to-link.txt": "t\n" });
  const base = { session_id: "b11", tool_use_id: "l1", tool_name: "Bash", cwd: rl };
  fire({ ...base, hook_event_name: "PreToolUse" });
  sh(
    rl,
    "mkdir dir; mkfifo ../pipe; ln -s ../pipe to-pipe; ln -s dir to-dir; ln -s none to-none; rm to-link.txt; ln -s was.txt to-link.txt; rm was.txt; mkfifo was.txt",
  );
  const ran = spawnSync("node", [hook, "claude"], {
    input: JSON.stringify({ ...base, hook_event_name: "PostToolUse" }),
    env: { ...process.env, HOME: home },
    timeout: 10_000,
    killSignal: "SIGKILL",
  });
  for (const pipe of ["../pipe", "was.txt"]) freePipe(path.join(rl, pipe));
  assert.equal(ran.signal, null, "the hook hangs");
  const after = new Map(
    rows("b11").map((line) => {
      const fields = line.split("\t");
      return [path.basename(fields[5]!), fields[8]];
    }),
  );
  assert.equal(after.get("to-pipe"), blobId("../pipe"));
  assert.equal(after.get("to-dir"), blobId("dir"));
  assert.equal(after.get("to-none"), blobId("none"));
  assert.equal(after.get("to-link.txt"), blobId("was.txt"));
});

await check("Bash: a link in place of a folder keeps the blobs of all links", () => {
  const rd = repo("rd", { "a.txt": "a\n" });
  sh(rd, "mkdir dir; echo d >dir/d.txt; ln -s a.txt changed");
  bash(rd, () => sh(rd, "rm -r dir; ln -s a.txt dir; ln -s none new; ln -sf none changed"), {
    session: "b12",
  });
  const after = new Map(
    rows("b12").map((line) => {
      const fields = line.split("\t");
      return [path.relative(rd, fields[5]!), fields[8]];
    }),
  );
  assert.equal(after.get("dir"), blobId("a.txt"));
  assert.equal(after.get("new"), blobId("none"));
  assert.equal(after.get("changed"), blobId("none"));
});

const rt = repo("rt", { "e.txt": "a\nb\n" });
const edit = (session: string, file: string, response: object) =>
  post(session, "Edit", rt, { file_path: file }, { filePath: file, ...response });

await check("Edit: before from originalFile, after from the file on disk", () => {
  const file = path.join(rt, "e.txt");
  fs.writeFileSync(file, "a\nB\n");
  const patch = [hunk(1, 1, [" a", "-b", "+B"])];
  edit("b2", file, { originalFile: "a\nb\n", structuredPatch: patch });
  assert.deepEqual(blobs("b2"), [[blobId("a\nb\n"), blobId("a\nB\n")]]);
  assert.equal(blobText(blobId("a\nB\n"), "b2", rt), "a\nB\n");
});

await check("Edit: a file that is not UTF-8 gets no before blob, not a wrong one", () => {
  const file = path.join(rt, "latin.txt");
  const patch = [hunk(1, 1, [" a", "-b", "+B"])];
  fs.writeFileSync(file, Buffer.from("\xe9\nB\n", "latin1"));
  edit("b10", file, { originalFile: "\u{FFFD}\nb\n", structuredPatch: patch });
  // originalFile of a UTF-16 file is clean text, but not the bytes of the file.
  fs.writeFileSync(file, Buffer.from("\u{FEFF}a\nB\n", "utf16le"));
  edit("b10", file, { originalFile: "a\nb\n", structuredPatch: patch });
  assert.deepEqual(
    blobs("b10").map(([before]) => before),
    ["", ""],
  );
});

await check("Edit: a U+FFFD that the edit adds keeps the before blob", () => {
  const file = path.join(rt, "e.txt");
  fs.writeFileSync(file, "a\n\u{FFFD}\n");
  const patch = [hunk(1, 1, [" a", "-b", "+\u{FFFD}"])];
  edit("b13", file, { originalFile: "a\nb\n", structuredPatch: patch });
  assert.deepEqual(blobs("b13"), [[blobId("a\nb\n"), blobId("a\n\u{FFFD}\n")]]);
});

await check("Edit: no originalFile, so a rebuild from oldString and newString", () => {
  const file = path.join(rt, "e.txt");
  fs.writeFileSync(file, "a\nC\n");
  const patch = [hunk(1, 1, [" a", "-B", "+C"])];
  edit("b3", file, {
    originalFile: null,
    oldString: "B",
    newString: "C",
    structuredPatch: patch,
  });
  assert.deepEqual(blobs("b3"), [[blobId("a\nB\n"), blobId("a\nC\n")]]);
});

await check("Edit: CRLF on disk, LF in originalFile, and mixed gives no before", () => {
  const file = path.join(rt, "crlf.txt");
  fs.writeFileSync(file, "a\r\nB\r\n");
  const patch = [hunk(1, 1, [" a", "-b", "+B"])];
  edit("b4", file, { originalFile: "a\nb\n", structuredPatch: patch });
  fs.writeFileSync(file, "a\r\nB\n");
  edit("b4", file, { originalFile: "a\nb\n", structuredPatch: patch });
  assert.deepEqual(blobs("b4"), [
    [blobId("a\r\nb\r\n"), blobId("a\r\nB\r\n")],
    ["", blobId("a\r\nB\n")],
  ]);
});

await check("Write that creates, and NotebookEdit: their blobs", () => {
  const file = path.join(rt, "w.txt");
  fs.writeFileSync(file, "w\n");
  create("b5", rt, file);
  const notebook = path.join(rt, "n.ipynb");
  fs.writeFileSync(notebook, '{"cells": ["x"]}\n');
  post(
    "b5",
    "NotebookEdit",
    rt,
    { notebook_path: notebook },
    {
      error: "",
      original_file: '{"cells": ["a"]}\n',
      updated_file: '{\n "cells": ["x"]\n}\n',
    },
  );
  assert.deepEqual(blobs("b5"), [
    ["", blobId("w\n")],
    [blobId('{"cells": ["a"]}\n'), blobId('{"cells": ["x"]}\n')],
  ]);
});

await check("a repo whose attributes convert CRLF: the blob of git", () => {
  const ra = repo("ra", { ".gitattributes": "*.txt text\n" });
  const file = path.join(ra, "c.txt");
  fs.writeFileSync(file, "a\r\n");
  create("b6", ra, file);
  const id = execFileSync("git", ["hash-object", "c.txt"], { cwd: ra }).toString().trim();
  assert.equal(id, blobId("a\n"));
  assert.deepEqual(blobs("b6"), [["", id]]);
  assert.equal(blobText(id, "b6", ra), "a\n");
});

await check("apply_patch: the blobs of the snapshot for the named files", () => {
  const cy = repo("cy", { "u.txt": "u\n" });
  const command = "*** Begin Patch\n*** Update File: u.txt\n@@\n-u\n+U\n*** End Patch";
  applyPatch("c2", cy, command, () => fs.writeFileSync(path.join(cy, "u.txt"), "U\n"));
  assert.deepEqual(blobs("c2", "codex"), [[blobId("u\n"), blobId("U\n")]]);
});

await check(
  "apply_patch through a link to a folder in a repo: the line and blobs of the snapshot",
  () => {
    const cl = repo("cl", {});
    sh(cl, "mkdir sub; printf 'a\\nu\\n' >sub/u.txt; echo d >sub/d.txt");
    const link = path.join(tmp, "cl-link");
    fs.symlinkSync(path.join(cl, "sub"), link);
    const command =
      "*** Begin Patch\n*** Update File: u.txt\n@@\n-u\n+U\n*** Delete File: d.txt\n*** End Patch";
    applyPatch("c3", link, command, () => sh(link, "printf 'a\\nU\\n' >u.txt; rm d.txt"));
    assert.deepEqual(logged("c3", "codex"), [
      `apply_patch\tM\t${cl}\t${cl}/sub/u.txt\t2`,
      `apply_patch\tD\t${cl}\t${cl}/sub/d.txt\t`,
    ]);
    assert.deepEqual(blobs("c3", "codex"), [
      [blobId("a\nu\n"), blobId("a\nU\n")],
      [blobId("d\n"), ""],
    ]);
  },
);

await check("SessionStart prunes old logs, old state, and old pending calls", () => {
  const old = new Date(Date.now() - 31 * 24 * 3600 * 1000);
  const day = new Date(Date.now() - 2 * 24 * 3600 * 1000);
  fs.mkdirSync(path.join(stateOf("old", "codex"), "pending"), {
    recursive: true,
  });
  fs.writeFileSync(logOf("old", "codex"), "x\n");
  fs.writeFileSync(path.join(stateOf("s1"), "pending", "stale"), "{}");
  for (const file of [
    logOf("old", "codex"),
    path.join(stateOf("old", "codex"), "pending"),
    stateOf("old", "codex"),
  ])
    fs.utimesSync(file, old, old);
  fs.utimesSync(path.join(stateOf("s1"), "pending", "stale"), day, day);
  fire({ session_id: "s5", hook_event_name: "SessionStart", cwd: r1 });
  assert.equal(fs.existsSync(logOf("old", "codex")), false);
  assert.equal(fs.existsSync(stateOf("old", "codex")), false);
  assert.equal(fs.existsSync(path.join(stateOf("s1"), "pending", "stale")), false);
  assert.equal(fs.existsSync(logOf("s1")), true);
  assert.equal(fs.existsSync(path.join(stateOf("s1"), "index")), true);
});

await check("the prune deletes the objects of a session with no log and no state", () => {
  const container = path.join(home, ".local/state/agent-changes/containers/box/claude/k1/objects");
  fs.mkdirSync(container, { recursive: true });
  fs.rmSync(logOf("b2"));
  fs.rmSync(logOf("b3"));
  fs.rmSync(stateOf("b3"), { recursive: true, force: true });
  fire({ session_id: "s5", hook_event_name: "SessionStart", cwd: r1 });
  // b2 keeps its state, so its objects stay.
  assert.equal(fs.existsSync(objectsOf("b2")), true);
  assert.equal(fs.existsSync(objectsOf("b3")), false);
  assert.equal(fs.existsSync(objectsOf("b1")), true);
  assert.equal(fs.existsSync(container), true);
});

await check("the prune deletes a call index by the time in its name", async () => {
  const calls = path.join(stateOf("s1"), "calls");
  const lost = path.join(calls, `lost.0.${Date.now()}.index`);
  const old = path.join(calls, "old.0.index");
  fs.writeFileSync(lost, "");
  fs.writeFileSync(old, "");
  await prune(nodeIo(), home, Date.now() + 12 * 3600 * 1000);
  assert.equal(fs.existsSync(lost), true);
  // A link with no time in its name is from before the mod.
  assert.equal(fs.existsSync(old), false);
  await prune(nodeIo(), home, Date.now() + 2 * 24 * 3600 * 1000);
  assert.equal(fs.existsSync(lost), false);
});

await check("the prune deletes the index copy of a snapshot that a timeout stopped", async () => {
  const index = path.join(stateOf("s1"), "index");
  const kept = fs.readdirSync(index);
  const stopped = `${kept[0]}.00000000-0000-0000-0000-000000000000.${Date.now()}`;
  for (const name of [stopped, `${stopped}.lock`]) fs.writeFileSync(path.join(index, name), "");
  await prune(nodeIo(), home, Date.now() + 12 * 3600 * 1000);
  assert.equal(fs.readdirSync(index).length, kept.length + 2);
  await prune(nodeIo(), home, Date.now() + 2 * 24 * 3600 * 1000);
  assert.deepEqual(fs.readdirSync(index), kept);
});

// ── The mod, with a stub $ over the real files ────────────────────────────────

type Hook = (...args: unknown[]) => Promise<unknown>;
const modHooks = new Map<string, Hook>();
register(
  ((event: string, ...rest: unknown[]) => modHooks.set(event, rest.at(-1) as Hook)) as never,
  {} as never,
);
/** The `$` of the mod, over Node: what the engine does for these calls. */
const stub$ = (session: string, cwd: string) => ({
  env: { get: async (name: string) => (name === "HOME" ? home : undefined) },
  session: { id: async () => session, cwd: async () => cwd },
  command: { register: async () => undefined },
  fs: {
    read: async (file: string) => fs.readFileSync(file, "utf8"),
    write: async (file: string, text: string) => {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, text);
    },
    exists: async (file: string) => fs.existsSync(file),
    stat: async (file: string, options?: { resolve?: boolean }) => {
      const found = fs.statSync(file);
      return {
        kind: found.isFile() ? "file" : "dir",
        size: found.size,
        mtimeMs: found.mtimeMs,
        isLink: fs.lstatSync(file).isSymbolicLink(),
        realPath: options?.resolve ? fs.realpathSync(file) : undefined,
      };
    },
    list: async (dir: string) => fs.readdirSync(dir).map((name) => ({ name })),
  },
  process: {
    run: async (argv: string[], init?: { env?: Record<string, string>; stdin?: string }) => {
      const ran = spawnSync(argv[0] ?? "", argv.slice(1), {
        input: init?.stdin,
        env: { ...process.env, ...init?.env },
        encoding: "utf8",
      });
      if (ran.error) throw ran.error;
      return {
        exitCode: ran.status ?? 1,
        stdout: ran.stdout,
        stderr: ran.stderr,
        isStdoutTruncated: false,
        isStderrTruncated: false,
      };
    },
  },
});
const modCall = (
  session: string,
  cwd: string,
  e: Record<string, unknown>,
  next: () => Promise<unknown>,
) => modHooks.get("tool.call")?.(stub$(session, cwd), e, next);
const callLinks = (session: string) => fs.readdirSync(path.join(stateOf(session), "calls"));

const rm = repo("rm", { "a.txt": lines(3) });

await check("mod Bash: a snapshot before next, the log after it", async () => {
  const ran = { result: {}, text: "" };
  const out = await modCall("m1", rm, { tool: "Bash", command: "x" }, async () => {
    sh(rm, "perl -i -pe 's/^l2$/two/' a.txt; echo n >n.txt");
    return ran;
  });
  assert.equal(out, ran);
  assert.deepEqual(logged("m1").sort(), [
    `Bash\tA\t${rm}\t${rm}/n.txt\t1`,
    `Bash\tM\t${rm}\t${rm}/a.txt\t2`,
  ]);
  assert.deepEqual(blobs("m1").sort(), [
    ["", blobId("n\n")],
    [blobId(lines(3)), blobId("l1\ntwo\nl3\n")],
  ]);
  assert.deepEqual(callLinks("m1"), []);
});

await check("mod: a REPL block call, then the main-loop turn end logs its format", async () => {
  const rr = repo("rr", {});
  const file = `${rr}/g.ts`;
  const write = (agentId?: string) =>
    modCall(
      "m5",
      rr,
      { tool: "Write", file_path: file, tool_use_id: "repl_1", agentId },
      async () => {
        fs.writeFileSync(file, "x  = 1\n");
        return { result: { type: "create", filePath: file, structuredPatch: [] }, text: "" };
      },
    );
  const turnEnd = (agentId?: string) =>
    modHooks.get("turn.complete")?.(stub$("m5", rr), { agentId }, async () => ({ text: "" }));
  await write();
  fs.writeFileSync(file, "x = 1;\n");
  // A subagent turn end leaves it: a main-loop block can still run.
  await turnEnd("a1");
  assert.equal(logged("m5").length, 1);
  await turnEnd();
  assert.deepEqual(logged("m5"), [`Write\tA\t${rr}\t${file}\t1`, `Format\tM\t${rr}\t${file}\t1`]);
  // The reconcile cleared its start, so the next turn end with no block logs nothing.
  fs.writeFileSync(file, "x = 2;\n");
  await turnEnd();
  assert.equal(logged("m5").length, 2);
});

await check("mod Bash: snapshots the repo of a cd in the command", async () => {
  await modCall("mcd", rm, { tool: "Bash", ...cdWrite }, async () => {
    sh(r4, "echo z >>a.txt");
    return { result: {}, text: "" };
  });
  assert.deepEqual(logged("mcd"), [cdRow("Bash")]);
});

await check("mod Bash: a new link gives the blob of git, also when it leads nowhere", async () => {
  const rk = repo("rk", { "a.txt": "a\n" });
  await modCall("mlk", rk, { tool: "Bash", command: "x" }, async () => {
    sh(rk, "ln -s a.txt b-link; ln -s none c-link");
    return { result: {}, text: "" };
  });
  assert.deepEqual(blobs("mlk"), [
    ["", blobId("a.txt")],
    ["", blobId("none")],
  ]);
});

await check("mod Bash: a denied call logs nothing and keeps no link", async () => {
  const denied = { deny: "no" };
  const out = await modCall("m1", rm, { tool: "Bash", command: "x" }, async () => {
    sh(rm, "echo d >d.txt");
    return denied;
  });
  assert.equal(out, denied);
  assert.equal(logged("m1").length, 2);
  assert.deepEqual(callLinks("m1"), []);
  fs.rmSync(path.join(rm, "d.txt"));
});

await check("mod Bash: a throw in the call passes up and keeps no link", async () => {
  await assert.rejects(
    modCall("m1", rm, { tool: "Bash", command: "x" }, async () => {
      throw new Error("boom");
    }) ?? Promise.resolve(),
    /boom/,
  );
  assert.deepEqual(callLinks("m1"), []);
});

await check("mod Edit and NotebookEdit: the line and blobs from the result", async () => {
  const file = path.join(rm, "a.txt");
  const before = fs.readFileSync(file, "utf8");
  const after = before.replace("two", "TWO");
  await modCall(
    "m2",
    rm,
    { tool: "Edit", file_path: file, old_string: "two", new_string: "TWO" },
    async () => {
      fs.writeFileSync(file, after);
      return {
        result: {
          filePath: file,
          oldString: "two",
          newString: "TWO",
          originalFile: before,
          structuredPatch: [hunk(1, 1, [" l1", "-two", "+TWO", " l3"])],
          userModified: false,
          replaceAll: false,
        },
        text: "",
      };
    },
  );
  // A failed Edit gives an error result, which logs nothing.
  await modCall("m2", rm, { tool: "Edit", file_path: file }, async () => ({
    result: "String not found",
    text: "String not found",
    isError: true,
  }));
  const notebook = path.join(rm, "n.ipynb");
  fs.writeFileSync(notebook, '{"cells": ["x"]}\n');
  await modCall(
    "m2",
    rm,
    { tool: "NotebookEdit", notebook_path: notebook, new_source: "x" },
    async () => ({
      result: {
        new_source: "x",
        cell_type: "code",
        language: "python",
        edit_mode: "replace",
        notebook_path: notebook,
        original_file: '{"cells": ["a"]}\n',
        updated_file: '{"cells": ["x"]}\n',
      },
      text: "",
    }),
  );
  assert.deepEqual(logged("m2"), [
    `Edit\tM\t${rm}\t${file}\t2`,
    `NotebookEdit\tM\t${rm}\t${notebook}\t1`,
  ]);
  assert.deepEqual(blobs("m2"), [
    [blobId(before), blobId(after)],
    [blobId('{"cells": ["a"]}\n'), blobId('{"cells": ["x"]}\n')],
  ]);
});

await check("mod /session-changes: one row per place, each file once", async () => {
  const run = (session: string, args = "") =>
    modHooks.get("command.run")?.(stub$(session, tmp), { args });
  const row = (tool: string, status: string, top: string, file: string) =>
    `s\te\t${tool}\t${status}\t${top}\t${file}\t\t\t\n`;
  fs.writeFileSync(
    logOf("m4"),
    row("Edit", "M", "/r/a", "/r/a/x") +
      row("Format", "M", "/r/a", "/r/a/x") +
      row("Bash", "D", "/r/a", "/r/a/y") +
      row("Write", "A", "", `${home}/n/z`) +
      row("Write", "A", "", "/r/new/x") +
      row("Bash", "A", "/r/new", "/r/new/y") +
      row("Edit", "M", "/r/new", "/r/new/y") +
      row("Bash", "C", "/r/a", "") +
      row("Bash", "A", "/tmp/r", "/tmp/r/x"),
  );
  assert.deepEqual(await run("m4"), {
    text: [
      "Files changed in this session:\n",
      "Repositories (2)\n  /r/a    2 files\n  /r/new  2 files\n",
      "Temporary repositories (1)\n  /tmp/r  1 file\n",
      "Outside a repository (1)\n  ~/n     1 file",
    ].join("\n"),
  });
  assert.deepEqual(await run("m4", "--files"), {
    text: [
      "Files changed in this session:\n",
      "Repositories (2)\n  /r/a    2 files\n    M   x\n    D   y\n",
      "  /r/new  2 files\n    A   x\n    A   y\n",
      "Temporary repositories (1)\n  /tmp/r  1 file\n    A   x\n",
      "Outside a repository (1)\n  ~/n     1 file\n    A   z",
    ].join("\n"),
  });
  assert.match(((await run("m4", "--file")) as { text: string }).text, /^Usage: /);
  assert.deepEqual(await run("none"), { text: "No changes logged in this session." });
  // The mod cannot read a log over 4 MiB, which must not look like no changes.
  const io = { ...nodeIo(), read: async () => undefined };
  assert.match(await report(io, { home, agent: "claude", session: "m4" }, tmp), /^Cannot read/);
});

await check(
  "mod /session-changes: sizes, uncommitted files, the net result, and a diff",
  async () => {
    const dir = repo("rs", { "a.txt": lines(3), "b.txt": "b\n", "c.txt": "c\n" });
    const step = (change: string) =>
      modCall("report1", dir, { tool: "Bash", command: "x" }, async () => {
        sh(dir, change);
        return { result: {}, text: "" };
      });
    await step("echo B >b.txt; echo t >tmp.txt; printf 'l1\\ntwo\\nl3\\n' >a.txt; rm c.txt");
    await step("git -c user.name=t -c user.email=t@t commit -q --no-verify -am x");
    // b.txt is back to its first text, and tmp.txt is gone again.
    await step("echo b >b.txt; rm tmp.txt; mkdir d; printf 'n\\n\\0' >d/bin; echo n >d/n.txt");
    // The places and the files share the columns of the numbers.
    const wide = `  ${dir}  4 files`.length;
    const run = async (args: string) =>
      ((await modHooks.get("command.run")!(stub$("report1", tmp), { args })) as { text: string })
        .text;
    assert.equal(
      await run(""),
      `Files changed in this session:\n\nTemporary repositories (1)\n  ${dir}  4 files  +2 -2  2 uncommitted`,
    );
    assert.equal(
      await run("--files"),
      [
        "Files changed in this session (* uncommitted):\n",
        `Temporary repositories (1)\n  ${dir}  4 files  +2 -2  2 uncommitted`,
        `${"    M   a.txt".padEnd(wide)}  +1 -1`,
        `${"    D   c.txt".padEnd(wide)}     -1`,
        `${"    A * d/bin".padEnd(wide)}         binary`,
        `${"    A * d/n.txt".padEnd(wide)}  +1`,
      ].join("\n"),
    );
    const diff = `M   ${dir}/a.txt  +1 -1\n@@ -1,3 +1,3 @@\n l1\n-l2\n+two\n l3`;
    // From the folder of the session, from a place, and absolute.
    for (const file of ["rs/a.txt", "a.txt", `${dir}/a.txt`])
      assert.equal(await run(`--diff ${file}`), `Diff of this session:\n\n${diff}`);
    assert.match(await run("--diff d/"), /A \* .*\/d\/bin  binary\n\nA \* .*\/d\/n\.txt  \+1\n@@ /);
    assert.equal(await run("--diff b.txt"), "No changes in this session: b.txt");
    assert.match(await run("--diff"), /^Usage: /);
  },
);

await check("mod session.start: prunes after the engine starts", async () => {
  const old = logOf("gone");
  fs.writeFileSync(old, "x\n");
  const month = new Date(Date.now() - 31 * 24 * 3600 * 1000);
  fs.utimesSync(old, month, month);
  const started = {};
  const out = await modHooks.get("session.start")?.(
    stub$("m3", tmp),
    { cwd: tmp },
    async () => started,
  );
  assert.equal(out, started);
  assert.equal(fs.existsSync(old), false);
});

// ── pi.ts, with a stub pi ─────────────────────────────────────────────────────

await check("pi edit: the input path, with the line of the details", () => {
  assert.deepEqual(piTools.edited({ firstChangedLine: 3 }, { path: "f.txt" }, "/w"), [
    { status: "M", path: "/w/f.txt", line: 3 },
  ]);
  assert.deepEqual(piTools.edited({}, { path: "@~/f.txt" }, "/w"), [
    { status: "M", path: path.join(os.homedir(), "f.txt"), line: undefined },
  ]);
});

await check("omp edit: one file, many files, create, delete, move", () => {
  // The details of real omp 18.8.7 edits, from the probe of 2026-10-14.
  assert.deepEqual(
    editFiles({ op: "update", path: "/w/f.txt", firstChangedLine: 3 }, { path: "f.txt" }, "/w"),
    [{ status: "M", path: "/w/f.txt", line: 3 }],
  );
  const many = {
    firstChangedLine: 2,
    perFileResults: [
      { path: "/w/f.txt", firstChangedLine: 2, op: "update" },
      { path: "/w/g.txt", firstChangedLine: 2, op: "update" },
    ],
  };
  assert.deepEqual(editFiles(many, { paths: ["f.txt", "g.txt"] }, "/w"), [
    { status: "M", path: "/w/f.txt", line: 2 },
    { status: "M", path: "/w/g.txt", line: 2 },
  ]);
  assert.deepEqual(editFiles({ op: "create", path: "/w/n.txt" }, {}, "/w"), [
    { status: "A", path: "/w/n.txt", line: 1 },
  ]);
  assert.deepEqual(editFiles({ op: "delete", path: "/w/g.txt" }, {}, "/w"), [
    { status: "D", path: "/w/g.txt", line: undefined },
  ]);
  assert.deepEqual(
    editFiles(
      {
        op: "update",
        path: "/w/b.txt",
        move: "/w/b.txt",
        sourcePath: "/w/a.txt",
        firstChangedLine: 4,
      },
      {},
      "/w",
    ),
    [
      { status: "D", path: "/w/a.txt" },
      { status: "A", path: "/w/b.txt", line: 4 },
    ],
  );
});

await check("pi paths: Unicode spaces and file URLs, as pi resolves them", () => {
  const at = (file: string) => piTools.edited({}, { path: file }, "/w")[0]?.path;
  assert.equal(at("a\u{A0}b.txt"), "/w/a b.txt");
  assert.equal(at("file:///x/a%20b.txt"), "/x/a b.txt");
});

// pi.ts reads the home folder of the process, so it gets the scratch HOME.
const realHome = process.env.HOME;
process.env.HOME = home;
const pr = repo("pr", { "f.txt": "a\nb\nc\n" });
type Handler = (event: Record<string, unknown>, ctx: unknown) => Promise<void>;
/**
 * Loads pi.ts or omp.ts with a stub pi. The result runs one tool call:
 * tool_call, the change, then a successful tool_result with the `result` fields.
 */
function load(title: "pi" | "omp", session: string) {
  const handlers = new Map<string, Handler>();
  (title === "pi" ? extension : ompExtension)({
    on: (name: string, handler: Handler) => handlers.set(name, handler),
    registerCommand: () => {},
  } as never);
  const ctx = { cwd: pr, sessionManager: { getSessionId: () => session } };
  return async (
    toolName: string,
    input: Record<string, unknown>,
    change = () => {},
    result: Record<string, unknown> = {},
    toolCallId = `c${++ids}`,
  ) => {
    await handlers.get("tool_call")?.({ toolName, toolCallId, input }, ctx);
    change();
    const event = { toolName, toolCallId, input, isError: false, ...result };
    await handlers.get("tool_result")?.(event, ctx);
  };
}

await check("pi bash: a call ID with | and / still snapshots", async () => {
  const call = load("pi", "p1");
  const change = () => sh(pr, "printf 'a\\nB\\nc\\n' > f.txt && printf 'new\\n' > n.txt");
  await call("bash", {}, change, {}, "call_x|fc_y/1");
  assert.deepEqual(logged("p1", "pi"), [
    `bash\tM\t${pr}\t${pr}/f.txt\t2`,
    `bash\tA\t${pr}\t${pr}/n.txt\t1`,
  ]);
});

await check("pi bash: snapshots the repo of a cd in the command", async () => {
  await load("pi", "p9")("bash", cdWrite, () => sh(r4, "echo z >>a.txt"));
  assert.deepEqual(logged("p9", "pi"), [cdRow("bash")]);
});

await check(
  "pi write: create gives line 1, update the first changed line, no change no line",
  async () => {
    const call = load("pi", "p2");
    const write = (file: string, text: string) =>
      call("write", { path: file, content: text }, () =>
        fs.writeFileSync(path.join(pr, file), text),
      );
    await write("w.txt", "one\ntwo\n");
    await write("w.txt", "one\ntwo\nthree\n");
    await write("w.txt", "one\ntwo\nthree\n");
    assert.deepEqual(logged("p2", "pi"), [
      `write\tA\t${pr}\t${pr}/w.txt\t1`,
      `write\tM\t${pr}\t${pr}/w.txt\t3`,
    ]);
    assert.deepEqual(blobs("p2", "pi"), [
      ["", blobId("one\ntwo\n")],
      [blobId("one\ntwo\n"), blobId("one\ntwo\nthree\n")],
    ]);
  },
);

await check("pi /session-changes: shows the places of the session", async () => {
  type Run = (args: string, ctx: unknown) => Promise<void>;
  let run: Run | undefined;
  extension({
    on: () => {},
    registerCommand: (_name: string, command: { handler: Run }) => (run = command.handler),
  } as never);
  const shown: string[] = [];
  await run?.("--files", {
    sessionManager: { getSessionId: () => "p2" },
    ui: { notify: (text: string) => shown.push(text) },
  });
  assert.deepEqual(shown, [
    `Files changed in this session (* uncommitted):\n\nTemporary repositories (1)\n  ${pr}  1 file  +3  1 uncommitted\n${"    A * w.txt".padEnd(`  ${pr}  1 file`.length)}  +3`,
  ]);
});

await check("pi: a call with no tool_result keeps no snapshot", async () => {
  const handlers = new Map<string, Handler>();
  extension({
    on: (name: string, handler: Handler) => handlers.set(name, handler),
    registerCommand: () => {},
  } as never);
  const ctx = { cwd: pr, sessionManager: { getSessionId: () => "p10" } };
  const call = { toolName: "bash", toolCallId: "blocked" };
  await handlers.get("tool_call")?.({ ...call, input: { command: "x" } }, ctx);
  const calls = path.join(stateOf("p10", "pi"), "calls");
  assert.equal(fs.readdirSync(calls).length, 1);
  await handlers.get("tool_execution_end")?.({ ...call, isError: true }, ctx);
  assert.deepEqual(fs.readdirSync(calls), []);
});

await check("pi edit: a file that is gone at the end keeps its before blob", async () => {
  const gone = path.join(pr, "gone.txt");
  fs.writeFileSync(gone, "g\n");
  await load("pi", "p12")("edit", { path: "gone.txt" }, () => fs.rmSync(gone));
  assert.deepEqual(blobs("p12", "pi"), [[blobId("g\n"), ""]]);
});

await check(
  "pi edit: a U+FFFD in a UTF-8 file keeps the before blob, other bytes do not",
  async () => {
    const file = path.join(pr, "fffd.txt");
    const call = load("pi", "p13");
    const run = (before: Uint8Array | string) => {
      fs.writeFileSync(file, before);
      return call("edit", { path: "fffd.txt" }, () => fs.writeFileSync(file, "x\n"));
    };
    await run("\u{FFFD}\n");
    await run(Buffer.from("\xe9\n", "latin1"));
    assert.deepEqual(blobs("p13", "pi"), [
      [blobId("\u{FFFD}\n"), blobId("x\n")],
      ["", blobId("x\n")],
    ]);
  },
);

await check("pi write: a named pipe does not hang the call", async () => {
  sh(pr, "mkfifo pipe");
  const done = load("pi", "p11")("write", { path: "pipe", content: "x" }).then(() => "done");
  const slow = new Promise((resolve) => setTimeout(resolve, 3000, "the hook hangs"));
  const first = await Promise.race([done, slow]);
  freePipe(path.join(pr, "pipe"));
  fs.rmSync(path.join(pr, "pipe"));
  assert.equal(first, "done");
});

await check("pi: an isError result that changed the file still logs", async () => {
  // lint-code sets isError on an edit or write that succeeded.
  const call = load("pi", "p6");
  const linted = { isError: true, details: { firstChangedLine: 1 } };
  await call(
    "edit",
    { path: "f.txt" },
    () => fs.writeFileSync(path.join(pr, "f.txt"), "L\n"),
    linted,
  );
  await call("write", { path: "l.txt" }, () => fs.writeFileSync(path.join(pr, "l.txt"), "l\n"), {
    isError: true,
  });
  await call("edit", { path: "f.txt" }, undefined, { isError: true });
  await call("write", { path: "l.txt" }, undefined, { isError: true });
  assert.deepEqual(logged("p6", "pi"), [
    `edit\tM\t${pr}\t${pr}/f.txt\t1`,
    `write\tA\t${pr}\t${pr}/l.txt\t1`,
  ]);
});

await check("omp: its own log, and a failed edit logs nothing", async () => {
  const call = load("omp", "p3");
  await call("edit", { path: "f.txt" }, undefined, { isError: true });
  const details = { op: "update", path: `${pr}/f.txt`, firstChangedLine: 2 };
  await call("edit", { path: "f.txt" }, undefined, { details });
  assert.deepEqual(logged("p3", "omp"), [`edit\tM\t${pr}\t${pr}/f.txt\t2`]);
  assert.deepEqual(logged("p3", "pi"), []);
});

await check("omp edit of two files: each file read at the call is its before", async () => {
  const call = load("omp", "p4");
  fs.writeFileSync(path.join(pr, "g.txt"), "g\n");
  const f = fs.readFileSync(path.join(pr, "f.txt"), "utf8");
  const change = () => {
    fs.writeFileSync(path.join(pr, "f.txt"), "F\n");
    fs.writeFileSync(path.join(pr, "g.txt"), "G\n");
  };
  const details = {
    perFileResults: [
      { path: `${pr}/f.txt`, op: "update", firstChangedLine: 1 },
      { path: `${pr}/g.txt`, op: "update", firstChangedLine: 1 },
    ],
  };
  await call("edit", { paths: ["f.txt", "g.txt"] }, change, { details });
  assert.deepEqual(blobs("p4", "omp"), [
    [blobId(f), blobId("F\n")],
    [blobId("g\n"), blobId("G\n")],
  ]);
});

await check("omp eval and ast_edit apply: a git snapshot around the call", async () => {
  const call = load("omp", "p5");
  await call("eval", { language: "py", code: "x" }, () =>
    fs.writeFileSync(path.join(pr, "eval.txt"), "e\n"),
  );
  // omp 19.6.1 with bash off. With bash on, resolve is the command of a bash call.
  await call("resolve", { reason: "x" }, () => fs.writeFileSync(path.join(pr, "f.txt"), "R\n"));
  assert.deepEqual(logged("p5", "omp"), [
    `eval\tA\t${pr}\t${pr}/eval.txt\t1`,
    `resolve\tM\t${pr}\t${pr}/f.txt\t1`,
  ]);
});
process.env.HOME = realHome;

await check("pi declares firstChangedLine for edit and no details for write", () => {
  const pkg = process.env.PI_PACKAGE;
  if (!pkg) return console.log("skip: PI_PACKAGE is not set");
  const edit = fs.readFileSync(path.join(pkg, "dist/core/tools/edit.d.ts"), "utf8");
  assert.match(edit, /firstChangedLine\?: number;/);
  const types = fs.readFileSync(path.join(pkg, "dist/core/extensions/types.d.ts"), "utf8");
  assert.match(types, /toolName: "write";\s+details: undefined;/);
  assert.match(types, /on\(event: "tool_call"/);
  assert.match(types, /on\(event: "tool_result"/);
});

console.log(process.exitCode ? `${checks} checks, some failed` : `${checks} checks pass`);
