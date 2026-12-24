/**
 * Run: node test/check.ts. Needs git; linters are stand-ins, not dependencies. The unit cases of
 * a linter module with logic of its own are in test/<module>.ts, and run first through the
 * imports below.
 */
import "./doc-refs.ts";
import "./org-tables.ts";
import "./tflint.ts";
import "./typos.ts";
import "./yaml.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { check as checkLint, lint, report, type Io } from "../core.ts";
import { nodeIo } from "../io.ts";
import { PROGRAM } from "../linters/org-tables.ts";
import extension from "../pi.ts";
import ompExtension from "../omp.ts";
import typeCheckExtension from "../../type-check-code/pi.ts";
import { settings, stub } from "./stub.ts";

const hook = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const codex = spawnSync("sh", [path.resolve(hook, "../../../dot_codex/modify_hooks.json")], {
  input: "{}",
  encoding: "utf8",
});
assert.equal(codex.status, 0, codex.stderr);
const configured = JSON.parse(codex.stdout).hooks;
assert.equal(
  configured.Stop.flatMap((group: { hooks: { command: string }[] }) => group.hooks).filter(
    (entry: { command: string }) => entry.command.includes("lint-code/command.ts"),
  ).length,
  1,
);
assert.ok(!JSON.stringify(configured.PostToolUse).includes("lint-code"));
delete process.env.AGENT_HOOKS_DISABLE;

const files = [
  "a.py",
  "b.tsx",
  "c.cjs",
  "c.mts",
  "c.cts",
  "d.bash",
  "e.yml",
  "/r/roles/f.yaml",
  "/m/main.tf",
  "g.tfvars",
  "h.md",
  "i.org",
];
const routed = stub();
await lint(files, routed.io, settings);
assert.deepEqual(routed.ran, [
  ["ruff", "check", "--quiet", "--no-cache", "a.py"],
  ["oxlint", "--deny-warnings", "--no-error-on-unmatched-pattern", "b.tsx"],
  ["oxlint", "--deny-warnings", "--no-error-on-unmatched-pattern", "c.cjs"],
  ["oxlint", "--deny-warnings", "--no-error-on-unmatched-pattern", "c.mts"],
  ["oxlint", "--deny-warnings", "--no-error-on-unmatched-pattern", "c.cts"],
  ["shellcheck", "-S", "warning", "-x", "-P", "SCRIPTDIR", "d.bash"],
  ["yamllint", "--strict", "-c", "/cfg/.yamllint", "e.yml"],
  [
    "ansible-lint",
    "-c",
    "/cfg/.ansible-lint",
    "--yamllint-file",
    "/cfg/.yamllint",
    "-q",
    "/r/roles/f.yaml",
  ],
  ["tflint", "--config=/cfg/.tflint.hcl", "--filter=main.tf", "--format=compact", "--no-color"],
  [
    "rumdl",
    "check",
    "--no-config",
    "--no-cache",
    "--enable",
    "MD011,MD042,MD045,MD051,MD052,MD056,MD057,MD066,MD068,MD070,MD083,MD084,MD086,MD091,MD092,MD094,MD095",
    "--color",
    "never",
    "--quiet",
    "h.md",
  ],
  ["awk", PROGRAM, "i.org"],
]);
assert.equal(routed.dirs.at(-3), "/m");
for (const output of [
  'Plugin missing. Did you run "tflint --init"?\n',
  "mise ERROR No version is set for shim: tflint\n",
  // With CI=1, and with MISE_VERBOSE=1.
  "\x1b[31mmise\x1b[0m \x1b[31mERROR\x1b[0m No version is set for shim: tflint\n",
  "Error: \n   0: \x1b[91mNo version is set for shim: tflint\x1b[0m\n",
]) {
  assert.equal(
    await lint(
      ["/m/main.tf"],
      {
        ...stub().io,
        run: async () => ({ exitCode: 1, output }),
      },
      settings,
    ),
    undefined,
  );
}
// The text of the mise error in a source line of a finding is not a missing linter.
const quoted = '1 | x = "No version is set for shim"\n';
assert.equal(
  await lint(
    ["a.py"],
    { ...stub().io, run: async () => ({ exitCode: 1, output: quoted }) },
    settings,
  ),
  quoted,
);
// A file that the hook cannot read is a coverage gap, and the other files keep their findings.
const denied: string[] = [];
const locked = stub();
assert.equal(
  await lint(
    ["locked.yaml", "a.py"],
    { ...locked.io, read: () => Promise.reject(new Error("EACCES: locked.yaml")) },
    { ...settings, notice: (message) => denied.push(message) },
  ),
  "ruff says no\n",
);
assert.deepEqual(denied, ["Lint coverage incomplete: Error: EACCES: locked.yaml"]);
// A file without an extension goes by its shebang. A .tmpl goes to shellcheck only, with its
// actions replaced, and only in a chezmoi source.
const scripts = stub(["/r/.chezmoiignore"], {
  "/r/bin/tool": "#!/usr/bin/env bash\necho\n",
  "/r/bin/flags": "#!/bin/bash -e\n",
  "/r/bin/fishy": "#!/usr/bin/env fish\n",
  // A shell name that is an argument of another interpreter.
  "/r/bin/python": "#!/usr/bin/env -S uv run --with sh --script\n",
  "/r/bin/env": "#!/usr/bin/env -S LANG=C /bin/dash -e\n",
  "/r/bin/busybox": "#! /bin/busybox sh\n",
  "/r/flags.sh.tmpl": "#!/usr/bin/env -S bash -eu\n",
  "/r/run_a.sh.tmpl":
    '{{ if eq .chezmoi.os "linux" -}}\n#!/bin/bash\nx={{ .a |\n quote }}\n{{ end }}\n',
  "/r/executable_b.tmpl": "#!/bin/sh\n",
  "/r/c.yaml.tmpl": "a: {{ .b }}\n",
});
await lint(
  [
    "/r/bin/tool",
    "/r/bin/fishy",
    "/r/run_a.sh.tmpl",
    "/r/executable_b.tmpl",
    "/r/c.yaml.tmpl",
    "/r/bin/flags",
    "/r/flags.sh.tmpl",
    "/r/bin/python",
    "/r/bin/env",
    "/r/bin/busybox",
  ],
  scripts.io,
  { ...settings, root: "/r" },
);
assert.deepEqual(scripts.ran, [
  ["shellcheck", "-S", "warning", "-x", "-P", "SCRIPTDIR", "/r/bin/tool"],
  ["shellcheck", "-S", "warning", "-s", "bash", "-"],
  ["shellcheck", "-S", "warning", "-s", "sh", "-"],
  ["shellcheck", "-S", "warning", "-x", "-P", "SCRIPTDIR", "/r/bin/flags"],
  ["shellcheck", "-S", "warning", "-s", "bash", "-"],
  ["shellcheck", "-S", "warning", "-x", "-P", "SCRIPTDIR", "/r/bin/env"],
  ["shellcheck", "-S", "warning", "-x", "-P", "SCRIPTDIR", "/r/bin/busybox"],
]);
assert.equal(scripts.inputs[1], ":\n#!/bin/bash\nx=__TMPL__\n\n:\n");
// A shell that ShellCheck does not support is skipped, also with a shell extension. A file without
// a shebang, with a supported shell, or with zsh only as an argument is checked.
const dialects = stub(["/r/.chezmoiignore"], {
  "/r/zsh.sh": "#!/bin/zsh\n",
  "/r/env.sh": "#!/usr/bin/env -S zsh -f\n",
  "/r/version.sh": "#! /opt/bin/zsh-5.9\n",
  "/r/fish.bash": "#!/usr/bin/env fish\n",
  "/r/attached.sh": "#!/usr/bin/env -Szsh -f\n",
  "/r/split.sh": "#!/usr/bin/env --split-string=zsh\n",
  "/r/tcsh.sh": "#!/bin/tcsh\n",
  "/r/zsh.sh.tmpl": "{{ if .a -}}\n#!/bin/zsh\n{{ end }}\n",
  "/r/none.sh": "echo\n#!/bin/zsh\n",
  "/r/bash.sh": "#!/bin/bash\n",
  "/r/ash.sh": "#!/bin/ash\n",
  "/r/argument.sh": "#!/bin/bash /opt/bin/zsh\n",
});
await lint(
  [
    "/r/zsh.sh",
    "/r/env.sh",
    "/r/version.sh",
    "/r/fish.bash",
    "/r/attached.sh",
    "/r/split.sh",
    "/r/tcsh.sh",
    "/r/zsh.sh.tmpl",
    "/r/none.sh",
    "/r/bash.sh",
    "/r/ash.sh",
    "/r/argument.sh",
  ],
  dialects.io,
  { ...settings, root: "/r" },
);
assert.deepEqual(
  dialects.ran.map((argv) => argv.at(-1)),
  ["/r/none.sh", "/r/bash.sh", "/r/ash.sh", "/r/argument.sh"],
);
// The shebang counts after any number of template actions, also on the line of the last one.
for (const start of [
  "{{ $a := 1 }}\n{{ $b := 2 }}\n{{ if .a -}}\n",
  "{{ if .a -}}",
  "{{- /*\ncomment\n*/ -}}\n",
]) {
  const after = stub(["/r/.chezmoiignore"], {
    "/r/zsh.sh.tmpl": `${start}#!/bin/zsh\n`,
    "/r/bash.sh.tmpl": `${start}#!/bin/bash\n`,
  });
  await lint(["/r/zsh.sh.tmpl", "/r/bash.sh.tmpl"], after.io, { ...settings, root: "/r" });
  assert.deepEqual(after.ran, [["shellcheck", "-S", "warning", "-s", "bash", "-"]]);
}
// A file that no linter checks is not read, so it gives no coverage notice when it is unreadable.
await lint(
  ["/o/run_a.sh.tmpl"],
  { ...stub().io, read: () => assert.fail("read a template outside a chezmoi source") },
  { ...settings, root: "/o", notice: assert.fail },
);
await lint(
  ["/o/a.sh", "/o/a.yaml"],
  { ...stub().io, read: () => assert.fail("read a file whose linter is off") },
  {
    ...settings,
    toolsOff: new Set(["shellcheck", "yamllint", "ansible-lint"]),
    notice: assert.fail,
  },
);
const elsewhere = stub([], { "/o/run_a.sh.tmpl": "#!/bin/sh\n" });
await lint(["/o/run_a.sh.tmpl"], elsewhere.io, { ...settings, root: "/o" });
assert.deepEqual(elsewhere.ran, []);
assert.equal(
  await lint(
    ["/r/run_a.sh.tmpl"],
    { ...scripts.io, run: async () => ({ exitCode: 1, output: "In - line 3:\n" }) },
    { ...settings, root: "/r" },
  ),
  "In /r/run_a.sh.tmpl line 3:\n",
);
// Repo keys: ansible-lint off gives Ansible YAML the yamllint checks; both off skip it.
const noAnsible = stub();
await lint(["/r/roles/a.yaml", "a.py"], noAnsible.io, {
  ...settings,
  root: "/r",
  toolsOff: new Set(["ansible-lint", "ruff"]),
});
assert.deepEqual(noAnsible.ran, [["yamllint", "--strict", "-c", "/cfg/.yamllint", "roles/a.yaml"]]);
const noYaml = stub();
await lint(["/r/roles/a.yaml", "/r/b.yaml"], noYaml.io, {
  ...settings,
  toolsOff: new Set(["yamllint", "ansible-lint"]),
});
assert.deepEqual(noYaml.ran, []);
const notices: string[] = [];
await lint(
  ["a.py", "b.py"],
  { ...stub().io, run: async () => undefined },
  { ...settings, notice: (message) => notices.push(message) },
);
assert.equal(notices.length, 1);
assert.match(notices[0]!, /ruff.*could not start/);
const timeouts: string[] = [];
await lint(
  ["a.py"],
  { ...stub().io, run: async () => ({ exitCode: -1, output: "timed out" }) },
  { ...settings, notice: (message) => timeouts.push(message) },
);
assert.match(timeouts[0]!, /timed out/);
const disabled = stub();
await lint(["a.py", "b.ts", "c.sh", "/m/d.tf"], disabled.io, { ...settings, disable: "py,sh tf" });
assert.deepEqual(
  disabled.ran.map((argv) => argv[0]),
  ["oxlint"],
);
assert.equal(await lint(["a.py"], disabled.io, { ...settings, disable: "all" }), undefined);
const missing: Io = {
  ...stub().io,
  run: async (argv) =>
    argv[0] === "ruff"
      ? undefined
      : {
          exitCode: argv[0] === "oxlint" ? 0 : 1,
          output: `${argv[0]}\n`,
        },
};
assert.equal(await lint(["a.py"], missing, settings), undefined);
assert.equal(await lint(["b.ts"], missing, settings), undefined);
assert.equal(await lint(["b.ts", "c.sh"], missing, settings), "oxlint\nshellcheck\n");
assert.equal(
  await checkLint(
    "/r",
    new Proxy(
      {},
      {
        get: () => () => assert.fail("disabled hook ran"),
      },
    ) as Io,
    { ...settings, hooksOff: "lint-prose,lint-code" },
  ),
  undefined,
);

// report turns an exception into a coverage notice, not a lint error.
assert.deepEqual(
  await report(
    "/r",
    {
      ...stub().io,
      run: async (argv) =>
        argv[1] === "rev-parse" ? { exitCode: 0, output: "/r\n" } : { exitCode: 1, output: "" },
    },
    settings,
  ),
  { notices: ["Lint coverage incomplete: Error: Cannot select lint targets: git diff failed"] },
);

// Paths come from NUL-separated git output, not shell text or file age.
for (const root of ["/tmp/repo", "/private/tmp/repo", "/var/tmp/repo", "/custom/tmp/repo"]) {
  const calls: string[][] = [];
  const io: Io = {
    ...stub([`${root}/a.py`]).io,
    run: async (argv) => {
      calls.push(argv);
      if (argv[1] === "rev-parse") return { exitCode: 0, output: `${root}\n` };
      if (argv[1] === "config") return { exitCode: 1, output: "" };
      return { exitCode: 0, output: "a.py\0docs/a.md\0" };
    },
  };
  assert.equal(await checkLint(root, io, { ...settings, tmpdir: "/custom/tmp" }), undefined);
  // A deleted document in a temp folder starts no search for its path.
  assert.ok(calls.every((argv) => argv[0] === "git" && argv[1] !== "grep"));
}

// Integration fixtures live under HOME because scratch repositories are skipped.
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.homedir(), ".lint-hook-check-")));
const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};
const git = (...args: string[]) => {
  const ran = spawnSync("git", ["-C", `${tmp}/repo`, ...args], { encoding: "utf8" });
  assert.equal(ran.status, 0, ran.stderr);
};
const repo = `${tmp}/repo`;
const bin = `${tmp}/bin`;
const log = `${tmp}/log`;
write(`${repo}/old.py`, "x = 1\n");
write(`${repo}/delete.py`, "x = 1\n");
write(`${repo}/.gitignore`, "ignored.py\n");
write(`${repo}/tsconfig.json`, "{}\n");
git("init", "-q");
git("add", ".");
git(
  "-c",
  "core.hooksPath=/dev/null",
  "-c",
  "user.name=t",
  "-c",
  "user.email=t@example.com",
  "commit",
  "-qm",
  "base",
);
for (const name of ["ruff", "shellcheck", "tsc", "pyrefly"]) {
  write(
    `${bin}/${name}`,
    `#!/bin/sh\necho '${name}' >>"$FAKE_LOG"\nprintf '%s\\n' "${name} error in $PWD: $*" "$FAKE_LINE"\nexit 1\n`,
  );
  fs.chmodSync(`${bin}/${name}`, 0o755);
}
// The stand-in typos finds nothing, or gives the report in FAKE_TYPOS and exits with
// FAKE_TYPOS_EXIT, else 2 for a finding. It is not in the log.
write(
  `${bin}/typos`,
  '#!/bin/sh\ncat >/dev/null\n[ -n "$FAKE_TYPOS" ] || exit 0\nprintf \'%s\\n\' "$FAKE_TYPOS"\nexit "${FAKE_TYPOS_EXIT:-2}"\n',
);
fs.chmodSync(`${bin}/typos`, 0o755);
const env = {
  ...process.env,
  PATH: `${bin}:${process.env.PATH}`,
  FAKE_LOG: log,
  CLAUDE_LINT_DISABLE: "",
};
/** Runs command.ts on a Stop payload; reason is the text of a block, else "". */
const command = (extra: object = {}, vars: Record<string, string> = {}) => {
  const ran = spawnSync(process.execPath, [`${hook}/command.ts`], {
    input: JSON.stringify({ cwd: repo, stop_hook_active: false, ...extra }),
    encoding: "utf8",
    env: { ...env, ...vars },
  });
  const { decision, reason } = ran.stdout ? JSON.parse(ran.stdout) : {};
  return { ...ran, reason: decision === "block" ? (reason as string) : "" };
};
// Exit 0 also for a block: see the case "No such file or directory" below.
const blocks = (ran: ReturnType<typeof command>) => {
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(ran.stderr, "");
  assert.ok(ran.reason, `no block: ${ran.stdout}`);
};
const passes = (ran: ReturnType<typeof command>) => {
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(ran.reason, "");
};
const starts = () => (fs.existsSync(log) ? fs.readFileSync(log, "utf8").trim().split("\n") : []);
const clear = () => fs.rmSync(log, { force: true });
try {
  const unicode = await nodeIo(tmp).run([
    process.execPath,
    "-e",
    "process.stdout.write(Buffer.from([0xc3]));setTimeout(() => process.stdout.write(Buffer.from([0xa9])), 50);",
  ]);
  assert.equal(unicode?.output, "é");
  assert.equal(await nodeIo(tmp).run([`${tmp}/missing-linter`]), undefined);
  const piped = await nodeIo(tmp).run(
    [process.execPath, "-e", "process.stdin.pipe(process.stdout)"],
    { stdin: "from stdin" },
  );
  assert.equal(piped?.output, "from stdin");
  // A program that spawn refuses to start is missing too, such as a link to itself.
  fs.symlinkSync("loop", `${tmp}/loop`);
  assert.equal(await nodeIo(tmp).run([`${tmp}/loop`]), undefined);
  // The time limit holds when a child of a wrapper script keeps the pipes open.
  const wrapperStart = Date.now();
  const stopped = await nodeIo(tmp, 500).run(["sh", "-c", "sleep 8 & wait"]);
  assert.deepEqual(stopped, { exitCode: -1, output: "timed out after 0.5 seconds" });
  assert.ok(Date.now() - wrapperStart < 5_000);
  passes(command()); // No changes.
  assert.deepEqual(starts(), []);
  const full = spawnSync(process.execPath, [`${hook}/repository.ts`, repo], {
    encoding: "utf8",
    env,
  });
  assert.equal(full.status, 1);
  assert.ok(full.stderr.includes("old.py")); // Clean tracked files are included.
  assert.deepEqual(starts(), ["ruff", "ruff"]);
  const changedOnly = (dir: string) =>
    spawnSync(process.execPath, [`${hook}/repository.ts`, "--changed", dir], {
      encoding: "utf8",
      env,
    });
  assert.equal(changedOnly(repo).status, 0); // --changed leaves out clean tracked files.
  assert.deepEqual(starts(), ["ruff", "ruff"]);
  // Installed packages without a .gitignore: thousands of files would use up the hook timeout. The
  // ignore file of the user can hold node_modules, so the repository turns it off.
  git("config", "core.excludesFile", "/dev/null");
  write(`${repo}/web/node_modules/example/a.py`, "x = 1\n");
  passes(command());
  assert.ok(
    !spawnSync(process.execPath, [`${hook}/repository.ts`, repo], {
      encoding: "utf8",
      env,
    }).stderr.includes("node_modules"),
  );
  // A tracked file there is the work of the repository.
  git("add", "web");
  blocks(command());
  git("rm", "-rqf", "web");
  const baseIo = nodeIo(repo);
  const unavailable: Io = {
    ...baseIo,
    run: (argv, options) =>
      argv[0] === "ruff" ? Promise.resolve(undefined) : baseIo.run(argv, options),
  };
  assert.match(
    (await checkLint(repo, unavailable, { ...settings, all: true }))!,
    /coverage incomplete: ruff/,
  );
  assert.equal(await checkLint(repo, unavailable, settings), undefined);
  clear();
  write(`${repo}/old.py`, "x = 2\n");
  git("add", "old.py"); // Includes staged and unstaged changes, once each.
  write(`${repo}/old.py`, "x = 3\n");
  write(`${repo}/space é.py`, "x = 2\n");
  write(`${repo}/new\nline.py`, "x = 2\n");
  write(`${repo}/ignored.py`, "x = 2\n");
  write(`${repo}/README.md`, "not code\n");
  fs.rmSync(`${repo}/delete.py`);
  fs.utimesSync(`${repo}/old.py`, new Date(2020, 0, 1), new Date(2020, 0, 1));
  const failed = command();
  blocks(failed);
  assert.ok(failed.reason.includes("Lint errors:"));
  // The correction names the command for the same files, and that command finds the same errors.
  assert.ok(failed.reason.includes("lint-code/repository.ts --changed"));
  // Claude Code takes exit code 2 with this text on stderr for a hook script that does not exist,
  // and lets the stop pass. A linter prints it when a source line of a finding holds it.
  const quotedLine = command({}, { FAKE_LINE: "No such file or directory" });
  blocks(quotedLine);
  assert.ok(quotedLine.reason.includes("\nNo such file or directory\n"));
  // A coverage notice goes with the errors in the reason.
  const partial = command({}, { FAKE_TYPOS: "bad config", FAKE_TYPOS_EXIT: "78" });
  blocks(partial);
  assert.match(partial.reason, /^Lint errors:[^]*coverage incomplete: typos: bad config\n$/);
  const rerun = changedOnly(repo);
  assert.equal(rerun.status, 1);
  assert.ok(rerun.stderr.includes("space é.py"));
  // A spelling finding asks for one correction, also with lint errors. The next stop reports it.
  const typo = "README.md:1:1: error: `hel` should be `help`";
  const spelled = command({}, { FAKE_TYPOS: typo, AGENT_HOOKS_DISABLE: "lint-code.ruff" });
  blocks(spelled);
  assert.ok(spelled.reason.includes(typo) && spelled.reason.includes("Decide for each"));
  assert.ok(!/lint errors/i.test(spelled.reason));
  // With real git, a finding on line 1 of old.py counts, which changed, and one on line 2 does not.
  const oldLine = (line: number) => typo.replace("README.md:1", `old.py:${line}`);
  const filtered = command(
    {},
    { FAKE_TYPOS: `${oldLine(1)}\n${oldLine(2)}`, AGENT_HOOKS_DISABLE: "lint-code.ruff" },
  );
  assert.ok(filtered.reason.includes(oldLine(1)) && !filtered.reason.includes(oldLine(2)));
  const respelled = command(
    { stop_hook_active: true },
    { FAKE_TYPOS: typo, AGENT_HOOKS_DISABLE: "lint-code.ruff" },
  );
  passes(respelled);
  assert.ok(JSON.parse(respelled.stdout).systemMessage.includes(typo));
  assert.ok(!respelled.stdout.includes("Decide for each"));
  const both = command({}, { FAKE_TYPOS: typo });
  blocks(both);
  assert.ok(both.reason.startsWith("Lint errors:") && both.reason.includes(typo));
  for (const vars of [
    { AGENT_HOOKS_DISABLE: "lint-code.ruff,lint-code.typos" },
    { AGENT_HOOKS_DISABLE: "lint-code.ruff", CLAUDE_LINT_DISABLE: "spell" },
  ] as Record<string, string>[])
    passes(command({}, { FAKE_TYPOS: typo, ...vars }));
  // The explicit full check fails on a finding, and the repo key turns typos off.
  const fullTypo = (key: string) => {
    git("config", "agent-hook.lint-code.ruff", "false");
    git("config", "agent-hook.lint-code.typos", key);
    const ran = spawnSync(process.execPath, [`${hook}/repository.ts`, repo], {
      encoding: "utf8",
      env: { ...env, FAKE_TYPOS: typo },
    });
    git("config", "--unset", "agent-hook.lint-code.ruff");
    git("config", "--unset", "agent-hook.lint-code.typos");
    return ran;
  };
  assert.equal(fullTypo("true").status, 1);
  assert.ok(fullTypo("true").stderr.includes(typo));
  assert.equal(fullTypo("false").status, 0);
  clear();
  const final = command({ stop_hook_active: true });
  passes(final);
  assert.ok(final.stdout.includes("Final lint verification"));
  assert.deepEqual(starts(), ["ruff", "ruff", "ruff"]);
  clear();
  command();
  assert.ok(failed.reason.includes("space é.py"));
  assert.ok(failed.reason.includes("new\nline.py"));
  assert.ok(!failed.reason.includes("ignored.py"));
  assert.ok(!failed.reason.includes("delete.py"));
  assert.deepEqual(starts(), ["ruff", "ruff", "ruff"]);
  fs.mkdirSync(`${repo}/nested`);
  assert.ok(command({ cwd: `${repo}/nested` }).reason.includes(`error in ${repo}:`));
  for (const [extra, vars] of [
    [{}, { AGENT_HOOKS_DISABLE: "lint-code" }],
    [{}, { CLAUDE_LINT_DISABLE: "all" }],
  ] as const) {
    clear();
    passes(command(extra, vars));
    assert.deepEqual(starts(), []);
  }
  // A session tool name turns off that linter only.
  clear();
  command({}, { AGENT_HOOKS_DISABLE: "lint-code.ruff" });
  assert.deepEqual(starts(), []);
  git("config", "agent-hook.lint-code.enabled", "false");
  passes(command());
  git("config", "--unset", "agent-hook.lint-code.enabled");
  // A tool key turns off one linter, also in the explicit full check.
  git("config", "agent-hook.lint-code.ruff", "false");
  clear();
  passes(command());
  const fullOff = spawnSync(process.execPath, [`${hook}/repository.ts`, repo], {
    encoding: "utf8",
    env,
  });
  assert.equal(fullOff.status, 0, fullOff.stderr);
  assert.deepEqual(starts(), []);
  git("config", "agent-hook.lint-code.ruff", "banana"); // Not a boolean: ruff stays on.
  blocks(command());
  git("config", "--unset", "agent-hook.lint-code.ruff");
  passes(command({ cwd: tmp })); // Outside git.
  const first = `${tmp}/first`;
  write(`${first}/first.py`, "x = 1\n");
  assert.equal(spawnSync("git", ["-C", first, "init", "-q"]).status, 0);
  blocks(command({ cwd: first })); // Before the first commit.

  Object.assign(process.env, env);
  type Handler = (event: unknown, ctx: unknown) => unknown | Promise<unknown>;
  const handlers = new Map<string, Handler[]>();
  const finalReports: string[] = [];
  const api = {
    on: (name: string, handler: Handler) => {
      handlers.set(name, [...(handlers.get(name) ?? []), handler]);
    },
    sendMessage: (message: { content: string }) => finalReports.push(message.content),
  };
  extension(api as never);
  typeCheckExtension(api as never);
  assert.deepEqual([...handlers.keys()].sort(), ["agent_before_settle", "agent_settled"]);
  const settle = async (outcome = "completed") => {
    let state = {
      entries: [] as { customType: string; content: string }[],
      continue: false,
      outcome,
    };
    for (const handler of handlers.get("agent_before_settle") ?? []) {
      const result = (await handler(state, { cwd: repo })) as Partial<typeof state> | undefined;
      if (result) state = { ...state, ...result };
    }
    return state;
  };
  const settled = async () => {
    for (const handler of handlers.get("agent_settled") ?? []) await handler({}, { cwd: repo });
  };
  clear();
  const initial = await settle();
  assert.equal(initial.continue, true);
  assert.deepEqual(
    initial.entries.map((entry) => entry.customType),
    ["lint-code", "type-check-code"],
  );
  assert.ok(initial.entries.every((entry) => entry.content.includes("error")));
  // A check that passed initially must not start a second correction run.
  write(`${repo}/new.ts`, "let x = 1;\n");
  assert.deepEqual((await settle()).entries, []);
  assert.equal((await settle()).continue, false);
  assert.ok(!starts().includes("tsc"));
  await settled();
  assert.ok(finalReports.some((message) => message.includes("Final lint verification")));
  const next = await settle();
  assert.deepEqual(
    next.entries.map((entry) => entry.customType),
    ["lint-code", "type-check-code"],
  );
  assert.ok(next.entries[1]?.content.includes("tsc error in"));
  await settled();
  clear();
  assert.equal((await settle("aborted")).continue, false);
  assert.equal((await settle("error")).continue, false);
  assert.deepEqual(starts(), []);

  let stop: Handler | undefined;
  ompExtension({
    on: (name, handler) => {
      assert.equal(name, "session_stop");
      stop = handler as Handler;
    },
  });
  const result = (await stop?.({ stop_hook_active: false }, { cwd: repo })) as {
    continue: boolean;
    additionalContext: string;
  };
  assert.equal(result.continue, true);
  assert.ok(result.additionalContext.includes("Lint errors:"));
  const verified = (await stop?.({ stop_hook_active: true }, { cwd: repo })) as {
    continue: boolean;
    additionalContext: string;
  };
  assert.equal(verified.continue, false);
  assert.ok(verified.additionalContext.includes("Final lint verification"));
  // Optional real-oxlint check: a file that the project config ignores gives no finding.
  if (spawnSync("oxlint", ["--version"]).status === 0) {
    write(`${repo}/.oxlintrc.json`, '{"ignorePatterns":["gen/**"]}\n');
    write(`${repo}/gen/a.js`, "let x = 1;\n");
    assert.equal(await lint([`${repo}/gen/a.js`], nodeIo(repo), settings), undefined);
    fs.rmSync(`${repo}/.oxlintrc.json`);
  }
  // Optional real-yamllint check: source fallback, strict warnings, and anchored ignores.
  if (spawnSync("yamllint", ["--version"]).status === 0) {
    const yaml = `${repo}/nested/policy.yaml`;
    write(yaml, "on: push\nempty:\npermissions: 0755\n");
    const yamlSettings = { configDir: `${hook}/config`, root: repo };
    assert.equal(await lint([yaml], nodeIo(repo), yamlSettings), undefined);
    write(yaml, "enabled: yes\nport: 80\nport: 443\n");
    const findings = await lint([yaml], nodeIo(repo), yamlSettings);
    assert.match(findings!, /truthy/);
    assert.match(findings!, /key-duplicates/);
    write(yaml, `a: ${"x ".repeat(48)}x\n`);
    assert.equal(await lint([yaml], nodeIo(repo), yamlSettings), undefined);
    write(yaml, `a: ${"x ".repeat(48)}xx\n`);
    assert.match((await lint([yaml], nodeIo(repo), yamlSettings))!, /line-length/);
    write(yaml, `url: https://example.com/${"y".repeat(120)}\n`);
    assert.equal(await lint([yaml], nodeIo(repo), yamlSettings), undefined);
    write(`${repo}/.yamllint`, "extends: default\nignore: |\n  /nested/policy.yaml\n");
    assert.equal(await lint([yaml], nodeIo(repo), yamlSettings), undefined);
    fs.rmSync(`${repo}/.yamllint`);
    // Contract with format-code: what oxfmt writes passes the YAML linters, also with a user
    // yamllint config that extends the default rules and a project .ansible-lint with no
    // skip_list. oxfmt writes one space before a comment and inside braces, and no `---`.
    const tools = ["oxfmt", "ansible-lint"].filter(
      (tool) => spawnSync(tool, ["--version"]).status === 0,
    );
    if (tools.includes("oxfmt")) {
      const url = `https://example.com/${"y".repeat(100)}`;
      const plain = `${repo}/nested/format.yaml`;
      const play = `${repo}/playbooks/site.yml`;
      write(plain, `a: 1  # comment\nopts: {a: 1}\nurl: ${url}\n`);
      write(
        play,
        `- name: Sample  # comment\n  hosts: all\n  vars:\n    opts: {a: 1}\n    url: ${url}\n` +
          "  tasks:\n    - name: Ping the hosts\n      ansible.builtin.ping:\n",
      );
      const formatted = spawnSync("oxfmt", [plain, play], { cwd: repo, encoding: "utf8" });
      assert.equal(formatted.status, 0, formatted.stderr);
      assert.match(fs.readFileSync(play, "utf8"), /Sample # comment\n[^]*\{ a: 1 \}/);
      write(`${tmp}/user-yamllint`, "extends: default\n");
      write(`${repo}/.ansible-lint`, "exclude_paths:\n  - .cache/\n");
      const userConfig = process.env.YAMLLINT_CONFIG_FILE;
      process.env.YAMLLINT_CONFIG_FILE = `${tmp}/user-yamllint`;
      try {
        const targets = tools.includes("ansible-lint") ? [plain, play] : [plain];
        assert.equal(await lint(targets, nodeIo(repo), yamlSettings), undefined);
      } finally {
        if (userConfig === undefined) delete process.env.YAMLLINT_CONFIG_FILE;
        else process.env.YAMLLINT_CONFIG_FILE = userConfig;
        fs.rmSync(`${repo}/.ansible-lint`);
      }
    }
  }
  for (const stopReason of ["aborted", "error"]) {
    assert.equal(
      await stop?.(
        { stop_hook_active: false, last_assistant_message: { stopReason } },
        { cwd: repo },
      ),
      undefined,
    );
  }
} finally {
  fs.rmSync(tmp, { recursive: true });
}
console.log("all pass");
