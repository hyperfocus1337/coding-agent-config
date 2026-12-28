/**
 * Self-check for ../core.ts, the checkers, and the adapters: the cases through command.ts in a
 * real git repository, and pi.ts and omp.ts with stubs. A stand-in tsc, pyrefly, and go on
 * PATH pass or fail, as FAKE_TSC, FAKE_PYREFLY, and FAKE_GO say, and log each start to FAKE_LOG.
 *
 * Run: node test/check.ts, from the hook directory. Needs git.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import extension from "../pi.ts";
import ompExtension from "../omp.ts";
import { check as typeCheck } from "../core.ts";
import { nodeIo } from "../io.ts";

const hook = path.dirname(import.meta.dirname);
// A hook that /toggle-hook turned off in the agent that runs this check
// still runs here.
delete process.env.AGENT_HOOKS_DISABLE;

let failures = 0;
async function check(what: string, run: () => void | Promise<void>) {
  try {
    await run();
  } catch (error) {
    failures += 1;
    console.error(`FAIL ${what}\n  ${(error as Error).message}`);
  }
}

// Under the temp folder, so the global format-staged-files hook skips the
// fixture commits. The real path, because git prints the real root.
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "type-check-code-test.")));
const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};
const bin = `${tmp}/bin`;
const missingImports =
  "ERROR app/main.py:1:8: Could not find import of `app.settings` [missing-import]\n" +
  "ERROR app/main.py:2:8: Could not find import of `fastapi` [missing-import]\n";
write(`${tmp}/missing-imports.txt`, missingImports);
write(
  `${bin}/tsc`,
  `#!/bin/sh
echo "tsc\${3:+ $3}" >>"$FAKE_LOG"
case "\${FAKE_TSC:-pass}" in
fail) echo "tsc error in $PWD\${3:+ $3}"; exit 2 ;;
slow) sleep 1; echo "tsc end" >>"$FAKE_LOG"; echo "tsc error in $PWD"; exit 2 ;;
esac
exit 0
`,
);
// With FAKE_TSC=slow, tsc logs its end 1 s after its start, so pyrefly logs its start before
// that end only when the checkers run in parallel.
write(
  `${bin}/pyrefly`,
  `#!/bin/sh
echo pyrefly >>"$FAKE_LOG"
case "\${FAKE_PYREFLY:-pass}" in
fail) echo "pyrefly error in $PWD"; exit 1 ;;
missing) cat "$FAKE_MISSING_IMPORTS" >&2; exit 1 ;;
interpreter) echo "pyrefly error in $PWD"; echo "No such file or directory (os error 2)" >&2; exit 1 ;;
nomatch) echo " WARN No Python files matched pattern(s)" >&2; exit 1 ;;
esac
exit 0
`,
);
write(
  `${bin}/go`,
  `#!/bin/sh
echo "go $*" >>"$FAKE_LOG"
case "\${FAKE_GO:-pass}" in
fail) echo "go error in $PWD: $*" >&2; exit 1 ;;
nomatch) echo "no packages to vet" >&2; exit 1 ;;
esac
exit 0
`,
);
fs.chmodSync(`${bin}/go`, 0o755);
fs.chmodSync(`${bin}/tsc`, 0o755);
fs.chmodSync(`${bin}/pyrefly`, 0o755);
const log = `${tmp}/log`;
const started = () => (fs.existsSync(log) ? fs.readFileSync(log, "utf8") : "");

const env = {
  ...process.env,
  PATH: `${bin}:${process.env.PATH}`,
  FAKE_LOG: log,
  FAKE_MISSING_IMPORTS: `${tmp}/missing-imports.txt`,
  FAKE_TSC: "fail",
  FAKE_PYREFLY: "fail",
  FAKE_GO: "fail",
};

/** Runs command.ts on a Stop payload; returns the exit code, the output, and the block reason. */
function run(cwd: string, extra: object = {}, vars: Record<string, string> = {}) {
  fs.rmSync(log, { force: true });
  const ran = spawnSync(process.execPath, [`${hook}/command.ts`], {
    input: JSON.stringify({
      hook_event_name: "Stop",
      stop_hook_active: false,
      cwd,
      ...extra,
    }),
    cwd,
    encoding: "utf8",
    env: { ...env, ...vars },
  });
  const { decision, reason } = ran.stdout.startsWith("{") ? JSON.parse(ran.stdout) : {};
  return {
    status: ran.status,
    out: ran.stdout + ran.stderr,
    stderr: ran.stderr,
    reason: decision === "block" ? (reason as string) : undefined,
  };
}
/** Checks that the stop is blocked with each text of `holds`, or passes with no output. */
async function expect(
  what: string,
  ran: ReturnType<typeof run>,
  outcome: "blocks" | "passes",
  ...holds: string[]
) {
  await check(what, () => {
    // Exit 0 also for a block: see the case "No such file or directory" below.
    assert.equal(ran.status, 0, ran.out);
    if (outcome === "passes") return assert.equal(ran.out, "");
    assert.equal(ran.stderr, "");
    assert.ok(ran.reason, `no block: ${ran.out}`);
    for (const text of holds) assert.ok(ran.reason.includes(text), `reason lacks '${text}'`);
  });
}

const git = (cwd: string, ...args: string[]) => {
  const done = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert.equal(done.status, 0, done.stderr);
};
const repo = `${tmp}/repo`;
write(`${repo}/README.md`, "Base.\n");
write(`${repo}/src/old.ts`, "let x = 1;\n");
write(`${repo}/src/old.py`, "x = 1\n");
git(repo, "init", "-q");
git(repo, "add", ".");
git(repo, "-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", "base");
/** Resets the repository to the base commit, then writes the files. */
function fresh(files: Record<string, string> = {}) {
  git(repo, "reset", "-q", "--hard");
  git(repo, "clean", "-qfdx");
  for (const [name, text] of Object.entries(files)) write(`${repo}/${name}`, text);
}
const tsconfig = { "tsconfig.json": "{}\n" };
const editedTs = { ...tsconfig, "src/old.ts": "let x = 2;\n" };
const editedPy = { "src/old.py": "x = 2\n" };
const tscFailed =
  "Type check failed. Fix the errors above, rerun the relevant checks, then stop. Report any remaining failures.";
const pyreflyFailed =
  "Type check failed. For missing imports, first verify the project configuration, import roots, and Python environment used by Pyrefly before changing imports. Use the project's existing dependency and environment setup. Do not suppress diagnostics or weaken checking to obtain a pass. Fix the cause, rerun the check, then stop. Report any remaining failures.";

// The stand-ins fail by default, so exit 0 with no output also means that no checker started.

// --- tsc ---
fresh();
await expect("no change starts no checker", run(repo), "passes");
fresh({ ...tsconfig, "a.md": "" });
await expect("a change with no .ts or .py file starts no checker", run(repo), "passes");
fresh({ "src/old.ts": "let x = 2;\n" });
await expect("a .ts file without tsconfig.json starts no tsc", run(repo), "passes");
fresh(editedTs);
await expect(
  "a changed .ts file with errors blocks",
  run(repo),
  "blocks",
  `tsc error in ${repo}\n${tscFailed}\n`,
);
await check("a changed .ts file starts tsc only", () => assert.equal(started(), "tsc\n"));
for (const name of ["new.tsx", "new.mts", "new.cts", "types.d.ts"]) {
  fresh({ ...tsconfig, [name]: "" });
  await expect(`an untracked ${name} file starts tsc`, run(repo), "blocks", tscFailed);
}
fresh({ ...tsconfig, "src/é.ts": "" });
await expect("a path that git quotes still counts for tsc", run(repo), "blocks", tscFailed);
fresh(editedTs);
await expect("tsc that passes does not block", run(repo, {}, { FAKE_TSC: "pass" }), "passes");
await check("tsc that passes: it started", () => assert.equal(started(), "tsc\n"));
fresh(tsconfig);
fs.rmSync(`${repo}/src/old.ts`);
await expect("a deleted .ts file starts no tsc", run(repo), "passes");
fresh(editedTs);
await expect(
  "tsc runs from the root, not the session folder",
  run(`${repo}/src`),
  "blocks",
  `tsc error in ${repo}\n`,
);

// The arguments of tsc in a nested project are --noEmit -p <config>, and the stand-in shows <config>.
const nested = { "apps/a/tsconfig.json": "{}\n", "apps/b/tsconfig.json": "{}\n" };
fresh({ ...nested, "apps/a/src/deep/x.ts": "" });
await expect(
  "a nested tsconfig.json starts tsc on it, from the root",
  run(repo),
  "blocks",
  `tsc error in ${repo} apps/a/tsconfig.json\n${tscFailed}\n`,
);
await check("a nested project without a changed file is not checked", () =>
  assert.equal(started(), "tsc apps/a/tsconfig.json\n"),
);
fresh({ ...nested, "apps/a/x.ts": "", "apps/a/y.ts": "", "apps/b/z.tsx": "" });
await check("each project with a changed file runs once, and the advice comes once", () => {
  const ran = run(repo);
  assert.equal(
    ran.reason,
    `tsc error in ${repo} apps/a/tsconfig.json\n` +
      `tsc error in ${repo} apps/b/tsconfig.json\n${tscFailed}\n`,
  );
  assert.deepEqual(started().trim().split("\n").sort(), [
    "tsc apps/a/tsconfig.json",
    "tsc apps/b/tsconfig.json",
  ]);
});
fresh({ ...tsconfig, ...nested, "apps/a/x.ts": "" });
run(repo);
await check("the nearest tsconfig.json wins over the root one", () =>
  assert.equal(started(), "tsc apps/a/tsconfig.json\n"),
);
fresh({ ...tsconfig, ...nested, "src/old.ts": "let x = 2;\n" });
run(repo);
await check("a file with no nearer tsconfig.json uses the root one", () =>
  assert.equal(started(), "tsc\n"),
);
/** Writes a stand-in tsc of a project, which fails and names itself. */
const localTsc = (folder: string) => {
  const file = `${repo}/${folder}node_modules/.bin/tsc`;
  write(file, `#!/bin/sh\necho "local tsc of ${folder || "root"}"\nexit 2\n`);
  fs.chmodSync(file, 0o755);
};
fresh({ ".gitignore": "node_modules\n", ...nested, "apps/a/x.ts": "", "apps/b/z.ts": "" });
localTsc("");
localTsc("apps/a/");
await expect(
  "tsc comes from the nearest node_modules, also of a parent folder",
  run(repo),
  "blocks",
  `local tsc of apps/a/\nlocal tsc of root\n${tscFailed}\n`,
);
await check("a local tsc replaces the one on PATH", () => assert.equal(started(), ""));
fs.chmodSync(`${repo}/apps/a/node_modules/.bin/tsc`, 0o644);
await expect(
  "a local tsc that is not executable leaves the search to the parent folders",
  run(repo),
  "blocks",
  `local tsc of root\nlocal tsc of root\n${tscFailed}\n`,
);
// A clone brings tracked files only, so a tracked tsc is a program that nobody installed.
fresh({ ...nested, "apps/a/x.ts": "" });
localTsc("apps/a/");
git(repo, "add", "-f", "apps/a/node_modules");
await expect(
  "a tsc that git tracks does not run",
  run(repo),
  "blocks",
  `tsc error in ${repo} apps/a/tsconfig.json\n${tscFailed}\n`,
);
await expect(
  "a tsc that git tracks does not run with GIT_LITERAL_PATHSPECS",
  run(repo, {}, { GIT_LITERAL_PATHSPECS: "1" }),
  "blocks",
  `tsc error in ${repo} apps/a/tsconfig.json\n${tscFailed}\n`,
);
fresh({ ...nested, "apps/a/x.ts": "", "tools/.bin/tsc": "#!/bin/sh\nexit 0\n" });
fs.chmodSync(`${repo}/tools/.bin/tsc`, 0o755);
fs.symlinkSync("../../tools", `${repo}/apps/a/node_modules`);
git(repo, "add", "-f", "apps/a/node_modules", "tools");
await expect(
  "a tsc behind a node_modules link that git tracks does not run",
  run(repo),
  "blocks",
  `tsc error in ${repo} apps/a/tsconfig.json\n${tscFailed}\n`,
);

// --runExternalCode runs code that the project names, so only git config turns it on.
fresh({
  ".gitignore": "node_modules\n",
  ...editedTs,
  "apps/a/tsconfig.json": "{}\n",
  "apps/a/x.ts": "",
});
write(`${repo}/node_modules/.bin/tsc`, '#!/bin/sh\necho "args: $*"\nexit 2\n');
fs.chmodSync(`${repo}/node_modules/.bin/tsc`, 0o755);
const externalCode = "agent-hook.type-check-code.tsc-external-code";
for (const [value, flag] of [
  [undefined, ""],
  ["false", ""],
  ["banana", ""],
  ["true", " --runExternalCode"],
]) {
  if (value) git(repo, "config", externalCode, value);
  await check(`tsc-external-code ${value ?? "not set"}: the arguments of tsc`, () =>
    assert.equal(
      run(repo).reason,
      `args: --noEmit${flag}\nargs: --noEmit -p apps/a/tsconfig.json${flag}\n${tscFailed}\n`,
    ),
  );
}
git(repo, "config", "--unset", externalCode);

// --- pyrefly ---
fresh(editedPy);
await expect(
  "a changed .py file with errors blocks",
  run(repo),
  "blocks",
  `pyrefly error in ${repo}\n${pyreflyFailed}\n`,
);
await check("a changed .py file starts pyrefly only", () => assert.equal(started(), "pyrefly\n"));
await check("missing imports preserve diagnostics and give setup guidance", () => {
  const ran = run(repo, {}, { FAKE_PYREFLY: "missing" });
  assert.equal(ran.reason, `${missingImports}${pyreflyFailed}\n`);
});
// Claude Code takes exit code 2 with this text on stderr for a hook script that does not exist,
// and lets the stop pass. pyrefly prints it when its configured interpreter does not exist.
await check("errors with 'No such file or directory' block with exit 0 and JSON", () => {
  const ran = run(repo, {}, { FAKE_PYREFLY: "interpreter" });
  assert.equal(ran.status, 0, ran.out);
  assert.equal(ran.stderr, "");
  assert.equal(
    ran.reason,
    `pyrefly error in ${repo}\nNo such file or directory (os error 2)\n${pyreflyFailed}\n`,
  );
});
fresh({ "new.py": "y = 1\n" });
await expect("an untracked .py file starts pyrefly", run(repo), "blocks", pyreflyFailed);
fresh({ "src/é.py": "y = 1\n" });
await expect("a path that git quotes still counts for pyrefly", run(repo), "blocks", pyreflyFailed);
fresh(editedPy);
await expect(
  "pyrefly that passes does not block",
  run(repo, {}, { FAKE_PYREFLY: "pass" }),
  "passes",
);
await check("pyrefly that passes: it started", () => assert.equal(started(), "pyrefly\n"));
await expect(
  "pyrefly that matches no files does not block",
  run(repo, {}, { FAKE_PYREFLY: "nomatch" }),
  "passes",
);
fresh();
fs.rmSync(`${repo}/src/old.py`);
await expect("a deleted .py file starts no pyrefly", run(repo), "passes");
fresh(editedPy);
await expect(
  "pyrefly runs from the root, not the session folder",
  run(`${repo}/src`),
  "blocks",
  `pyrefly error in ${repo}\n`,
);

// --- go vet ---
const goFailed =
  "Go check failed. The paths above are relative to the folder of the go.mod file. Fix the errors, run go vet ./... in that folder again, then stop. Report any remaining failures.";
fresh({ "src/a.go": "package a\n" });
await expect("a .go file without go.mod starts no go vet", run(repo), "passes");
fresh({ "go.mod": "module example.com/a\n", "src/a.go": "package a\n" });
await expect(
  "a .go file with errors blocks",
  run(repo),
  "blocks",
  `go error in ${repo}: vet ./...\n${goFailed}\n`,
);
await check("a changed .go file starts go vet only", () =>
  assert.equal(started(), "go vet ./...\n"),
);
await expect("go vet that passes does not block", run(repo, {}, { FAKE_GO: "pass" }), "passes");
await expect(
  "go vet that finds no packages does not block",
  run(repo, {}, { FAKE_GO: "nomatch" }),
  "passes",
);
fresh({ "go.mod": "module example.com/a\n", "b/go.mod": "module example.com/b\n", "b/c/x.go": "" });
run(repo);
await check("a nested go.mod starts go vet on that module only", () =>
  assert.equal(started(), "go vet -C b ./...\n"),
);

// --- More than one checker ---
fresh({ ...editedTs, ...editedPy });
await expect(
  "both checkers report, tsc first",
  run(repo),
  "blocks",
  `tsc error in ${repo}\n${tscFailed}\npyrefly error in ${repo}\n${pyreflyFailed}\n`,
);
await expect(
  "a checker that passes leaves the errors of the other",
  run(repo, {}, { FAKE_TSC: "pass" }),
  "blocks",
  `pyrefly error in ${repo}\n${pyreflyFailed}\n`,
);
await check("the checkers run in parallel", () => {
  const ran = run(repo, {}, { FAKE_TSC: "slow" });
  assert.ok(ran.reason, ran.out);
  // Either checker can start first. In sequence, pyrefly would start after "tsc end".
  const lines = started().trim().split("\n");
  assert.deepEqual([lines.slice(0, 2).sort(), lines[2]], [["pyrefly", "tsc"], "tsc end"]);
});

// --- Skips ---
await expect(
  "stop_hook_active lets the stop pass",
  run(repo, { stop_hook_active: true }),
  "passes",
);
await expect(
  "AGENT_HOOKS_DISABLE that names the hook lets the stop pass",
  run(repo, {}, { AGENT_HOOKS_DISABLE: "lint-code,type-check-code" }),
  "passes",
);
await expect(
  "AGENT_HOOKS_DISABLE that names one checker skips only that checker",
  run(repo, {}, { AGENT_HOOKS_DISABLE: "lint-code type-check-code.tsc" }),
  "blocks",
  `pyrefly error in ${repo}\n${pyreflyFailed}\n`,
);
await check("AGENT_HOOKS_DISABLE that names one checker: the other starts", () =>
  assert.equal(started(), "pyrefly\n"),
);
git(repo, "config", "agent-hook.type-check-code.enabled", "false");
await expect("git config that turns the hook off lets the stop pass", run(repo), "passes");
git(repo, "config", "--unset", "agent-hook.type-check-code.enabled");
git(repo, "config", "agent-hook.type-check-code.pyrefly", "false");
await expect(
  "git config that turns one checker off skips only that checker",
  run(repo),
  "blocks",
  `tsc error in ${repo}\n${tscFailed}\n`,
);
git(repo, "config", "agent-hook.type-check-code.pyrefly", "banana");
await expect(
  "a value that is not a boolean keeps the checker on",
  run(repo),
  "blocks",
  pyreflyFailed,
);
git(repo, "config", "--unset", "agent-hook.type-check-code.pyrefly");
const gitDir = process.env.PATH?.split(":").find((dir) => fs.existsSync(`${dir}/git`));
await expect(
  "missing checkers are skipped",
  run(repo, {}, { PATH: `${gitDir}:/usr/bin:/bin` }),
  "passes",
);
write(`${tmp}/plain/a.ts`, "");
write(`${tmp}/plain/a.py`, "x = 1\n");
write(`${tmp}/plain/tsconfig.json`, "{}\n");
await expect("a folder outside git is skipped", run(`${tmp}/plain`), "passes");
const first = `${tmp}/first`;
write(`${first}/a.ts`, "");
write(`${first}/tsconfig.json`, "{}\n");
git(first, "init", "-q");
await expect("before the first commit, untracked files count", run(first), "blocks", tscFailed);

// --- pi.ts, with a stub ---

Object.assign(process.env, env);
fresh(editedTs);

type Handler = (event: unknown, ctx: unknown) => Promise<unknown>;
const piHandlers = new Map<string, Handler>();
extension({
  on: (name: string, handler: Handler) => piHandlers.set(name, handler),
} as never);
const prior = {
  type: "custom_message",
  customType: "other",
  content: "earlier errors",
  display: true,
};
const end = (outcome = "completed") =>
  piHandlers.get("agent_before_settle")?.(
    { type: "agent_before_settle", outcome, entries: [prior], continue: true },
    { cwd: `${repo}/src` },
  );
await check("pi.ts: checks at settlement and preserves earlier findings", async () => {
  assert.deepEqual([...piHandlers.keys()].sort(), ["agent_before_settle", "agent_settled"]);
  const result = (await end()) as {
    continue: boolean;
    entries: { customType: string; content: string }[];
  };
  assert.equal(result.continue, true);
  assert.equal(result.entries[0], prior);
  assert.equal(result.entries[1]?.customType, "type-check-code");
  assert.ok(result.entries[1]?.content.includes(`tsc error in ${repo}`));
});
await check("pi.ts: correction boundaries do not check again", async () => {
  assert.equal(await end(), undefined);
  assert.equal(await end(), undefined);
});
await check("pi.ts: settlement resets the guard", async () => {
  await piHandlers.get("agent_settled")?.({}, {});
  assert.ok(await end());
  await piHandlers.get("agent_settled")?.({}, {});
});
await check("pi.ts: a stopped or failed run starts nothing", async () => {
  assert.equal(await end("aborted"), undefined);
  assert.equal(await end("error"), undefined);
});

// --- omp.ts, with a stub ---

let ompHandler: Handler | undefined;
const registered: string[] = [];
ompExtension({
  on: (name: string, handler: Handler) => {
    registered.push(name);
    ompHandler = handler;
  },
} as never);
const stop = (stopHookActive = false, stopReason = "stop") =>
  ompHandler?.(
    {
      type: "session_stop",
      stop_hook_active: stopHookActive,
      last_assistant_message: { role: "assistant", stopReason },
    },
    { cwd: `${repo}/src` },
  );
await check("omp.ts: registers session_stop only", () =>
  assert.deepEqual(registered, ["session_stop"]),
);
await check("omp.ts: continues with the errors as context", async () => {
  const result = (await stop()) as {
    continue?: boolean;
    additionalContext?: string;
  };
  assert.equal(result.continue, true);
  assert.ok(result.additionalContext?.includes(`tsc error in ${repo}`));
});
await check("omp.ts: the stop after a continuation passes", async () =>
  assert.equal(await stop(true), undefined),
);
await check("omp.ts: a stopped or failed run starts nothing", async () => {
  assert.equal(await stop(false, "aborted"), undefined);
  assert.equal(await stop(false, "error"), undefined);
});

// --- io.ts ---

await check("io.ts: a character split across two chunks stays whole", async () => {
  // The two bytes of é, written 50 ms apart, arrive as two chunks.
  const script =
    "process.stdout.write(Buffer.from([0xc3]));" +
    "setTimeout(() => process.stdout.write(Buffer.from([0xa9])), 50);";
  const ran = await nodeIo().run([process.execPath, "-e", script], tmp);
  assert.equal(ran?.stdout, "é");
});
await check("io.ts: a program that runs past its time is timedOut", async () => {
  const ran = await nodeIo(100).run([process.execPath, "-e", "setTimeout(() => {}, 5000)"], tmp);
  assert.equal(ran?.timedOut, true);
  assert.notEqual(ran?.exitCode, 0);
});
await check("io.ts: the programs of one check share one time limit", async () => {
  const io = nodeIo(1000);
  const sleeper = [process.execPath, "-e", "setTimeout(() => {}, 5000)"];
  await io.run(sleeper, tmp);
  const start = Date.now();
  assert.equal((await io.run(sleeper, tmp))?.timedOut, true);
  assert.ok(Date.now() - start < 500, "the second program got a time limit of its own");
});
await check("io.ts: no program starts after the time limit", async () => {
  const io = nodeIo(1);
  await new Promise((resolve) => setTimeout(resolve, 20));
  // A start of a program that does not exist gives undefined.
  assert.equal((await io.run([`${tmp}/no-program`], tmp))?.timedOut, true);
});
await check("io.ts: a child that keeps the pipes open does not hold the time limit", () => {
  // sh ignores SIGTERM and so does its child sleep, which holds stdout for 10 s. In a program of
  // its own, because command.ts must also end while the checker still runs.
  const script =
    `import { nodeIo } from ${JSON.stringify(`${hook}/io.ts`)};` +
    `const ran = await nodeIo(100).run(["sh", "-c", "trap '' TERM; sleep 10; :"], ".");` +
    "process.stdout.write(String(ran?.timedOut));";
  const ran = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
    encoding: "utf8",
    timeout: 8000,
  });
  assert.equal(ran.signal, null, "it still waits after 8 s");
  assert.equal(ran.stdout, "true", ran.stderr);
});

// --- core.ts, with a stub ---

await check("a checker that runs past its time gives a notice, not an error", async () => {
  const done = { exitCode: 0, stdout: "", stderr: "" };
  const report = await typeCheck(
    "/repo",
    {
      isFile: async (path) => path.endsWith("/tsconfig.json"),
      isProgram: async () => false,
      run: async ([program, ...args]) => {
        if (program === "tsc") return { exitCode: 1, stdout: "", stderr: "", timedOut: true };
        if (args[0] === "rev-parse") return { ...done, stdout: "/repo\n" };
        if (args[0] === "diff") return { ...done, stdout: "a.ts\0" };
        return args[0] === "config" ? { ...done, exitCode: 1 } : done;
      },
    },
    {},
  );
  assert.equal(report.errors, undefined);
  assert.deepEqual(report.notices, [
    "Type check coverage incomplete: tsc did not finish within its time limit, so it checked nothing.",
  ]);
});
await check("at most 4 projects run at once, and a notice names its project", async () => {
  const done = { exitCode: 0, stdout: "", stderr: "" };
  let running = 0;
  let most = 0;
  let runs = 0;
  const report = await typeCheck(
    "/repo",
    {
      isFile: async (path) => /\/p\d\/tsconfig\.json$/.test(path),
      isProgram: async () => false,
      run: async ([program, ...args]) => {
        if (args[0] === "rev-parse") return { ...done, stdout: "/repo\n" };
        if (args[0] === "diff")
          return { ...done, stdout: [1, 2, 3, 4, 5, 6].map((n) => `p${n}/a.ts\0`).join("") };
        if (program !== "tsc") return { ...done, exitCode: 1 };
        runs += 1;
        most = Math.max(most, ++running);
        await new Promise((resolve) => setTimeout(resolve, 5));
        running -= 1;
        return args[2] === "p6/tsconfig.json" ? { ...done, exitCode: 1, timedOut: true } : done;
      },
    },
    {},
  );
  assert.deepEqual([runs, most], [6, 4]);
  assert.equal(report.errors, undefined);
  assert.deepEqual(report.notices, [
    "Type check coverage incomplete: tsc on p6/tsconfig.json did not finish within its time limit, so it checked nothing.",
  ]);
});
await check("one git process finds the tracked node_modules of all projects", async () => {
  const done = { exitCode: 0, stdout: "", stderr: "" };
  const queries: string[][] = [];
  const programs: string[] = [];
  await typeCheck(
    "/repo",
    {
      isFile: async (path) => /\/p\d\/tsconfig\.json$/.test(path),
      isProgram: async (path) => /^\/repo\/(p[12]\/)?node_modules\/\.bin\/tsc$/.test(path),
      run: async ([program = "", ...args]) => {
        if (args.includes("rev-parse")) return { ...done, stdout: "/repo\n" };
        if (args.includes("diff")) return { ...done, stdout: "p1/a.ts\0p2/a.ts\0p3/a.ts\0" };
        if (args.includes("config")) return { ...done, exitCode: 1 };
        if (program !== "git") programs.push(program);
        else if (!args.includes("--others")) {
          queries.push(args);
          return { ...done, stdout: "p1/Node_modules/.bin/tsc\0p2/node_modules_old/x\0" };
        }
        return done;
      },
    },
    {},
  );
  assert.equal(queries.length, 1);
  assert.deepEqual(programs, [
    "/repo/node_modules/.bin/tsc",
    "/repo/p2/node_modules/.bin/tsc",
    "/repo/node_modules/.bin/tsc",
  ]);
});

fs.rmSync(tmp, { recursive: true });
if (failures) {
  console.error(`${failures} failed`);
  process.exitCode = 1;
} else console.log("all pass");
