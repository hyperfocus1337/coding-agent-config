/**
 * Git pre-commit hook, not an agent hook: formats the staged files through
 * the command.ts of format-code, then stages the result, so the commit holds
 * the formatted text. A Bash command that writes a file and commits it in one
 * call gets past the PostToolUse formatters, which run after the commit.
 * ~/.config/git/config sets this hook for every commit, and the gate below
 * limits it to agent sessions. Never stops a commit: always exits 0. Design
 * notes: docs/internals/implementation.md.
 *
 * Run: node main.ts pre-commit <git process ID>, from git as a pre-commit hook,
 * and node main.ts post-commit <git process ID>, from git as a post-commit hook.
 */

import { spawn, spawnSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";

// Each agent sets its own variable in the processes it starts. Your own
// commits do not get the hook.
const env = process.env;
const agent =
  env.CLAUDECODE === "1" ||
  env.PI_CODING_AGENT === "true" ||
  env.OMPCODE === "1" ||
  !!env.CODEX_THREAD_ID;
if (!agent) process.exit(0);

// --literal-pathspecs: a file named `*.md` names that file only.
const git = (args: string[], input?: string) =>
  spawnSync("git", ["--literal-pathspecs", ...args], {
    cwd: root,
    encoding: "utf8",
    input,
    // The default limit of 1 MB cuts the file lists of a large commit.
    maxBuffer: Infinity,
  });
// Git runs a pre-commit hook at the root already. `git hook run` from a
// subfolder does not, and the formatters find .prettierignore from here.
let root = process.cwd();
const top = git(["rev-parse", "--show-toplevel"]);
if (top.status !== 0) process.exit(0);
// Only the newline that git adds: the name of a folder can end in a space.
const line = (out: string) => out.replace(/\n$/, "");
root = line(top.stdout);
const fields = (out: string) => out.split("\0").filter(Boolean);
const fromStdin = ["--pathspec-from-file=-", "--pathspec-file-nul"];

const read = (file: string) => {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return undefined;
  }
};

// The process ID of git, the same in both runs of one commit.
const commit = process.argv[3] ?? "";
// The files the pre-commit run restaged: `<commit>\0`, then
// `<blob before>\0<path>\0` for each. In the git folder, so each worktree has
// its own.
const record = resolve(root, line(git(["rev-parse", "--git-path", "format-staged-files"]).stdout));

// `git commit <path>` commits a temporary index, so the restage misses the
// real index, and `git status` shows the file as MM. Git writes the real
// index before post-commit, and gives this run that index. Put back the
// HEAD version of each restaged file whose entry still holds the blob from
// before the format. A record of another git process comes from a commit that
// a later hook stopped.
if (process.argv[2] === "post-commit") {
  const [owner, ...entries] = fields(read(record) ?? "");
  rmSync(record, { force: true });
  if (owner !== commit) process.exit(0);
  const stale: string[] = [];
  for (let i = 0; i + 1 < entries.length; i += 2) {
    const [blob, rel] = [entries[i]!, entries[i + 1]!];
    if (git(["rev-parse", "-q", "--verify", `:0:${rel}`]).stdout.trim() === blob) stale.push(rel);
  }
  if (stale.length) git(["reset", "-q", ...fromStdin], stale.join("\0"));
  process.exit(0);
}

rmSync(record, { force: true });
// --cached reads $GIT_INDEX_FILE, so `commit -a` and `commit <path>`, which
// build a temporary index, get the files they are about to commit. Each
// child gets the git variables through the environment. --raw gives the
// mode and the blob of the index side.
const staged = fields(
  git(["diff", "--cached", "--raw", "-z", "--no-abbrev", "--no-renames", "--diff-filter=ACM"])
    .stdout,
);
// Unstaged changes in a file: `git add` would commit those too.
const unstaged = new Set(fields(git(["diff", "--name-only", "-z"]).stdout));
const blobs = new Map<string, string>();
for (let i = 0; i + 1 < staged.length; i += 2) {
  // `:<old mode> <new mode> <old blob> <new blob> <status>`. A regular file
  // has mode 100644 or 100755. A symlink or a submodule does not.
  const [, mode = "", , blob = ""] = staged[i]!.split(" ");
  const rel = staged[i + 1]!;
  if (mode.startsWith("100") && !unstaged.has(rel)) blobs.set(rel, blob);
}
if (!blobs.size) process.exit(0);

const files = [...blobs.keys()];
const before = files.map((rel) => read(`${root}/${rel}`));
// One run of format-code for all files. file_paths is not in an agent
// payload: format-code takes it from this hook only.
const payload = JSON.stringify({
  hook_event_name: "PostToolUse",
  cwd: root,
  tool_input: { file_paths: files.map((rel) => `${root}/${rel}`) },
});
const ran = spawn(process.execPath, [`${homedir()}/.claude/hooks/format-code/command.ts`], {
  cwd: root,
  // The session toggle of /toggle-hook turns off the agent hooks only, not
  // this commit-time format. Node leaves an undefined variable out. The
  // git config of /toggle-hook --repo still applies: format-code reads it.
  // format-code runs git in the folder of each file, where a relative GIT_DIR
  // names no repository.
  env: {
    ...env,
    AGENT_HOOKS_DISABLE: undefined,
    GIT_DIR: env.GIT_DIR && resolve(env.GIT_DIR),
  },
  stdio: ["pipe", "ignore", "ignore"],
  // A process group of its own, so that stop() reaches each child process of a
  // formatter. One that runs on could overwrite a later edit.
  detached: true,
});
const stop = () => {
  try {
    process.kill(-ran.pid!, "SIGKILL");
  } catch {
    // No process of the group runs.
  }
};
// A signal to the group of git does not reach the group of the formatters, and
// this process cannot handle SIGKILL. The guard stops the formatters when this
// process ends first: its read then ends. It has a group of its own too.
const guard = spawn("sh", ["-c", `read -r _; kill -KILL -${ran.pid}`], {
  detached: true,
  stdio: ["pipe", "ignore", "ignore"],
});
guard.on("error", () => {});
// The limit of the Codex entry of format-code.
const timer = setTimeout(stop, 30_000);
const code = await new Promise<number | null>((done) => {
  ran.on("exit", done);
  ran.on("error", () => done(null));
  // command.ts can end before it reads the payload.
  ran.stdin.on("error", () => {});
  ran.stdin.end(payload);
});
clearTimeout(timer);
stop();
guard.kill("SIGKILL");
// null: stopped at the limit, or not started. 1: format-code failed or stopped a
// formatter, which can leave a file that is written in part.
if (code !== 0) process.exit(0);

const formatted = new Map(files.map((rel) => [rel, read(`${root}/${rel}`)]));
let changed = files.filter((rel, i) => formatted.get(rel) !== before[i]);
if (!changed.length) process.exit(0);
// Fails when another process holds the lock of the index. A `git status` holds it
// for a moment only, so try again for 2 s. After that, the commit takes the files
// as staged.
// shortcut: a git in another language than English does not try again, match the
// translated message when such a git is in use.
for (let tries = 1; ; tries += 1) {
  const added = git(["add", ...fromStdin], changed.join("\0"));
  if (added.status === 0) break;
  if (tries > 20 || !added.stderr?.includes(".lock': File exists")) process.exit(0);
  await new Promise((done) => setTimeout(done, 100));
  // A file that got a later edit, or a new staged version, stays as staged.
  changed = changed.filter(
    (rel) =>
      read(`${root}/${rel}`) === formatted.get(rel) &&
      git(["rev-parse", "-q", "--verify", `:0:${rel}`]).stdout.trim() === blobs.get(rel),
  );
  if (!changed.length) process.exit(0);
}
writeFileSync(record, `${commit}\0${changed.map((rel) => `${blobs.get(rel)}\0${rel}\0`).join("")}`);
// Git passes pre-commit stderr through, also with `commit -q`. Without these
// lines, a changed file size is the only trace of the restage.
for (const rel of changed)
  process.stderr.write(`format-staged-files: reformatted and restaged ${rel}\n`);
