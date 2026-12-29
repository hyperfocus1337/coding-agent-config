/**
 * Checks ../core.ts with stub dcg results, ../io.ts with stub dcg scripts,
 * ../freehand.ts with a stub binary, and ../pi.ts with a stub pi. The last group runs the installed dcg and is
 * skipped when ~/.local/bin/dcg is missing.
 *
 * Run: node test/check.ts, from the hook directory.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  APPROVAL_HINT,
  check,
  ENV_FILE,
  FAILURE,
  FALLBACK,
  type Io,
  RETRY_HINT,
  retried,
  verdict,
  withApprovalHint,
} from "../core.ts";
import { DCG, nodeIo } from "../io.ts";
import extension from "../pi.ts";
import { ENV_COMMANDS } from "./env-commands.ts";

const tmp = mkdtempSync(join(tmpdir(), "block-destructive-commands-test-"));
process.on("exit", () => rmSync(tmp, { recursive: true, force: true }));
// Keep the caller's session and git toggles out of these checks.
delete process.env.AGENT_HOOKS_DISABLE;
process.env.GIT_CONFIG_GLOBAL = join(tmp, "gitconfig");
process.env.GIT_CONFIG_NOSYSTEM = "1";
process.env.GIT_CONFIG_COUNT = "0";
// The retry state, in core.ts, guard.sh, and pi.ts.
process.env.TMPDIR = tmp;

const stub = (exitCode: number, stdout = ""): Io => ({
  dcg: async () => ({ exitCode, stdout }),
});
const deny = JSON.stringify({
  hookSpecificOutput: {
    permissionDecision: "deny",
    permissionDecisionReason: "reset discards work",
    ruleId: "core.git:reset-hard",
    packId: "core.git",
    allowOnceCode: "123456",
  },
});
const guardrails = JSON.stringify({
  hookSpecificOutput: {
    permissionDecision: "deny",
    permissionDecisionReason: "Reason: self-weakening",
    ruleId: "careful_company_running_windows.guardrails:dcg-policy-self-weakening",
    packId: "careful_company_running_windows.guardrails",
  },
});
const expected =
  "reset discards work\nRule: core.git:reset-hard\nUser approval: dcg allow-once 123456";

// core: hook denials exit 0 and preserve the rule and approval code.
assert.equal(await check("ls", stub(0)), undefined);
assert.equal(await check("x", stub(0, deny)), expected);
assert.equal(await check("x", stub(1, deny)), expected);
const complete = JSON.stringify({
  hookSpecificOutput: {
    permissionDecision: "deny",
    permissionDecisionReason: expected,
    ruleId: "core.git:reset-hard",
    allowOnceCode: "123456",
  },
});
assert.equal(await check("x", stub(0, complete)), expected, "do not duplicate details");
assert.equal(
  await check("x", stub(0, '{"hookSpecificOutput":{"permissionDecision":"deny"}}')),
  FALLBACK,
);
assert.equal(
  await check(
    "x",
    stub(
      0,
      JSON.stringify({
        hookSpecificOutput: { permissionDecision: "deny", allowOnceCode: "not-a-code" },
      }),
    ),
  ),
  FALLBACK,
  "do not invent an approval command",
);
assert.equal(
  await check("x", stub(0, '{"hookSpecificOutput":{"permissionDecision":"allow"}}')),
  undefined,
);
for (const output of ["not json", "null", "[]", '{"hookSpecificOutput":{}}']) {
  assert.equal(await check("x", stub(0, output)), FAILURE);
}
assert.equal(await check("x", stub(1, "not json")), FALLBACK);
assert.equal(await check("x", stub(1, "{}")), FALLBACK);
for (const code of [2, 3, 127, -1]) assert.equal(await check("x", stub(code)), FAILURE);
assert.equal(await check("x", { dcg: async () => undefined }), FAILURE);
// verdict: only a denial with a pack ID outside the guardrails pack is confirmable.
assert.deepEqual(await verdict("x", stub(0, deny)), { reason: expected, confirmable: true });
assert.equal((await verdict("x", stub(0, guardrails)))?.confirmable, false, "guardrails");
assert.equal((await verdict("x", stub(0, complete)))?.confirmable, false, "no pack ID");
assert.equal((await verdict("x", stub(1)))?.confirmable, false, "exit 1 fallback");
assert.equal((await verdict("x", stub(2)))?.confirmable, false, "failure");
// retried: true only for the same session, directory, and command.
assert.equal(retried("s1", "/a", "x"), false);
assert.equal(retried("s1", "/a", "x"), true);
assert.equal(retried("s1", "/a", "x"), true, "later attempts ask too");
assert.equal(retried("s1", "/b", "x"), false, "another directory");
assert.equal(retried("s1", "/a", "y"), false, "another command");
assert.equal(retried("s2", "/a", "x"), false, "another session");
writeFileSync(join(tmp, "not-a-directory"), "");
assert.equal(retried("s1", "/a", "x", join(tmp, "not-a-directory")), false, "no state denies");
assert.equal(retried("s1", "/a", "x", join(tmp, "not-a-directory")), false);
let ran = false;
await check("  ", { dcg: async () => ((ran = true), undefined) });
assert.equal(ran, false, "an empty command does not run dcg");

// io: hook argv, self-heal guard, stdin payload, and a dcg that cannot start.
const script = (name: string, body: string) => {
  const path = join(tmp, name);
  writeFileSync(path, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  return path;
};
const echo = script(
  "echo",
  `printf '%s|' "$@" "$DCG_NO_SELF_HEAL" "$DCG_FAIL_CLOSED"; IFS= read -r payload; printf '%s' "$payload"`,
);
const command = 'git -C "a b" rev-parse --show-toplevel';
assert.deepEqual(await nodeIo(tmp, echo).dcg(command), {
  exitCode: 0,
  stdout: "hook|1|1|" + JSON.stringify({ tool_name: "Bash", tool_input: { command }, cwd: tmp }),
});
assert.equal(await nodeIo(tmp, join(tmp, "missing")).dcg("ls"), undefined);
assert.equal(await nodeIo(join(tmp, "missing"), echo).dcg("ls"), undefined);

// Toggles are read on each call, not when nodeIo is created.
const io = nodeIo(tmp, echo);
for (const value of ["block-destructive-commands", "lint-code,block-destructive-commands\ttypo"]) {
  process.env.AGENT_HOOKS_DISABLE = value;
  assert.equal(await check(command, io), undefined, "session toggle still allows");
}
process.env.AGENT_HOOKS_DISABLE = "block-destructive-commands-extra";
assert.ok(await io.dcg(command), "only the exact hook name turns it off");
delete process.env.AGENT_HOOKS_DISABLE;
const global = process.env.GIT_CONFIG_GLOBAL;
writeFileSync(global, '[agent-hook "block-destructive-commands"]\n enabled = false\n');
assert.equal(await check(command, io), undefined, "global toggle");
const repo = join(tmp, "repo");
mkdirSync(repo);
assert.equal(spawnSync("git", ["init", repo]).status, 0);
const localConfig = join(repo, ".git", "config");
const config = (value: string) =>
  writeFileSync(localConfig, `[agent-hook "block-destructive-commands"]\n enabled = ${value}\n`);
config("true");
assert.ok(await nodeIo(repo, echo).dcg(command), "repo true overrides global false");
writeFileSync(global, "");
config("false");
assert.equal(await check(command, nodeIo(repo, echo)), undefined, "repo toggle");
config("banana");
assert.ok(await nodeIo(repo, echo).dcg(command), "invalid config keeps dcg on");

// Command hooks preserve stdin, dcg output, and self-heal setting, but fail closed.
const home = join(tmp, "home");
mkdirSync(join(home, ".local", "bin"), { recursive: true });
writeFileSync(
  join(home, ".local", "bin", "dcg"),
  '#!/bin/sh\nprintf "%s|" "$DCG_NO_SELF_HEAL" "$DCG_FAIL_CLOSED"\ncat\nexit 1\n',
  { mode: 0o755 },
);
const payload = JSON.stringify({ tool_name: "PowerShell", tool_input: { command }, cwd: repo });
const shell = (off = "") =>
  spawnSync("sh", [new URL("../guard.sh", import.meta.url).pathname], {
    cwd: repo,
    env: { ...process.env, HOME: home, AGENT_HOOKS_DISABLE: off },
    input: payload,
    encoding: "utf8",
  });
let result = shell();
assert.equal(result.status, 2);
assert.equal(result.stdout, `1|1|${payload}`);
for (const off of ["block-destructive-commands", "lint-code,block-destructive-commands\ttypo"]) {
  result = shell(off);
  assert.equal(result.status, 0);
  assert.equal(result.stdout, "");
}
assert.equal(shell("block-destructive-commands-extra").status, 2);
config("false");
assert.equal(shell().stdout, "");
assert.equal(shell().status, 0);
config("true");
writeFileSync(global, '[agent-hook "block-destructive-commands"]\n enabled = false\n');
assert.equal(shell().status, 2, "repo true overrides global false");
config("false");
assert.equal(shell().status, 0);
writeFileSync(localConfig, "");
assert.equal(shell().status, 0, "global false applies without a repo key");
writeFileSync(global, "");
assert.equal(shell().status, 2, "unset config keeps dcg on");

// Codex: a guard process that cannot start or times out blocks the command. No other hook does.
const codex = spawnSync(
  "sh",
  [new URL("../../../../dot_codex/modify_hooks.json", import.meta.url).pathname],
  { input: "{}", encoding: "utf8" },
);
assert.equal(codex.status, 0, codex.stderr);
type Group = { hooks: { command: string; onFailure?: string }[] };
const blocking = (Object.values(JSON.parse(codex.stdout).hooks) as Group[][])
  .flat()
  .flatMap((group) => group.hooks)
  .filter((entry) => entry.onFailure !== undefined);
assert.deepEqual(
  blocking.map((entry) => [entry.command, entry.onFailure]),
  [['sh "$HOME/.claude/hooks/block-destructive-commands/guard.sh"', "block"]],
);

// Missing binaries, execution errors, malformed output, and timeouts block.
const binary = join(home, ".local", "bin", "dcg");
rmSync(binary);
assert.equal(shell().status, 2, "missing dcg");
assert.equal(await check("ls", nodeIo(tmp, binary)), FAILURE);
// Each fake reads stdin like the real dcg: an early exit makes the guard's write fail with EPIPE.
for (const code of [0, 1, 2, 3, 127]) {
  writeFileSync(binary, `#!/bin/sh\ncat >/dev/null\nexit ${code}\n`, { mode: 0o755 });
  assert.equal(shell().status, code === 0 ? 0 : 2, `dcg exit ${code}`);
}
writeFileSync(binary, '#!/bin/sh\ncat >/dev/null\nprintf "not json"\n', { mode: 0o755 });
assert.equal(shell().status, 2, "invalid JSON");
for (const output of [
  "null",
  "[]",
  "1",
  '{"hookSpecificOutput":{}}',
  '{"permissionDecision":"deny"}',
  '{"error":"failed"}',
]) {
  writeFileSync(binary, `#!/bin/sh\ncat >/dev/null\nprintf '%s' '${output}'\n`, { mode: 0o755 });
  assert.equal(shell().status, 2, `invalid response ${output}`);
  assert.equal(await check("x", stub(0, output)), FAILURE, `core: invalid response ${output}`);
}
writeFileSync(binary, `#!/bin/sh\ncat >/dev/null\nprintf '{}'\n`, { mode: 0o755 });
assert.equal(shell().status, 0, "an empty object allows");
// dcg asks when it could not verify a command: guard.sh keeps the ask, core.ts blocks.
const unverified = '{"hookSpecificOutput":{"permissionDecision":"ask"}}';
writeFileSync(binary, `#!/bin/sh\ncat >/dev/null\nprintf '%s' '${unverified}'\n`, { mode: 0o755 });
assert.equal(shell().status, 0);
assert.equal(shell().stdout, unverified, "keep the ask of dcg");
assert.equal(await check("x", stub(0, unverified)), FAILURE);
writeFileSync(binary, `#!/bin/sh\ncat >/dev/null\nprintf '%s' '${deny}'\n`, { mode: 0o755 });
assert.equal(shell().stdout, deny, "keep JSON denials; no code in the reason, no hint");
writeFileSync(binary, `#!/bin/sh\ncat >/dev/null\nprintf '%s' '${complete}'\n`, { mode: 0o755 });
const approval = JSON.parse(complete);
approval.hookSpecificOutput.permissionDecisionReason += `\n\n${APPROVAL_HINT}`;
assert.deepEqual(JSON.parse(shell().stdout), approval, "a code in the reason adds the hint");
writeFileSync(binary, `#!/bin/sh\ncat >/dev/null\nprintf '%s' '${deny}'\n`, { mode: 0o755 });
// --ask, from Claude Code: a confirmable denial goes to the agent with a hint,
// and the same command again becomes a permission prompt, only in the modes
// that surely show it.
let session = 0;
const ask = (
  mode: string | undefined,
  input = JSON.stringify({
    tool_name: "Bash",
    tool_input: { command },
    permission_mode: mode,
    session_id: `guard-${++session}`,
    cwd: repo,
  }),
) =>
  spawnSync("sh", [new URL("../guard.sh", import.meta.url).pathname, "--ask"], {
    cwd: repo,
    env: { ...process.env, HOME: home, AGENT_HOOKS_DISABLE: "" },
    input,
    encoding: "utf8",
  });
const hinted = JSON.parse(deny);
hinted.hookSpecificOutput.permissionDecisionReason += `\n\n${RETRY_HINT}`;
for (const mode of ["default", "acceptEdits", "plan", "auto"]) {
  const input = JSON.stringify({
    tool_name: "Bash",
    tool_input: { command },
    permission_mode: mode,
    session_id: `mode-${mode}`,
    cwd: repo,
  });
  result = ask(mode, input);
  assert.equal(result.status, 0);
  assert.deepEqual(JSON.parse(result.stdout), hinted, "the first denial goes to the agent");
  result = ask(mode, input);
  assert.equal(result.status, 0);
  assert.deepEqual(JSON.parse(result.stdout).hookSpecificOutput, {
    hookEventName: "PreToolUse",
    permissionDecision: "ask",
    permissionDecisionReason: "dcg core.git:reset-hard",
  });
}
for (const mode of ["bypassPermissions", "dontAsk", undefined]) {
  const input = JSON.stringify({ tool_input: { command }, permission_mode: mode, session_id: "k" });
  assert.equal(ask(mode, input).stdout, deny, `${mode} keeps the denial`);
  assert.equal(ask(mode, input).stdout, deny, `${mode} keeps the denial on a retry`);
}
writeFileSync(binary, `#!/bin/sh\ncat >/dev/null\nprintf '%s' '${guardrails}'\n`, { mode: 0o755 });
const again = JSON.stringify({
  tool_input: { command },
  permission_mode: "default",
  session_id: "g",
});
// The guardrails fixture has no allow-once code, so it gets no hint.
assert.equal(ask("default", again).stdout, guardrails, "guardrails keeps the denial");
assert.equal(ask("default", again).stdout, guardrails, "guardrails keeps it on a retry");
assert.equal(withApprovalHint("no code"), "no code", "no code, no hint");
// The ! prefix gives dcg no terminal, and dcg then refuses an approval without --yes. In a
// terminal, the user keeps the confirmation of dcg.
assert.match(APPROVAL_HINT, /with a ! prefix and --yes added in Claude Code and pi/);
assert.match(APPROVAL_HINT, /without --yes in a terminal/);
writeFileSync(binary, `#!/bin/sh\ncat >/dev/null\nprintf '%s' '${deny}'\n`, { mode: 0o755 });
assert.equal(ask("default", "not json").status, 2, "a malformed payload blocks");
const hangs = '#!/bin/sh\ntrap "" TERM\nwhile :; do :; done\n';
writeFileSync(binary, hangs, { mode: 0o755 });
const timed = spawnSync("sh", [new URL("../guard.sh", import.meta.url).pathname], {
  cwd: repo,
  env: { ...process.env, HOME: home },
  input: payload,
  encoding: "utf8",
  timeout: 8000,
});
assert.equal(timed.status, 2, "internal timeout blocks before the agent timeout");
assert.equal(await check("ls", nodeIo(tmp, binary)), FAILURE);

// Freehand: a denial is a nonzero exit, with a reason on stderr that fits in
// the 1000 characters that Freehand gives the model.
const freehand = (input: string, off = "", env = home) =>
  spawnSync("node", [new URL("../freehand.ts", import.meta.url).pathname], {
    cwd: repo,
    env: { ...process.env, HOME: env, AGENT_HOOKS_DISABLE: off },
    input,
    encoding: "utf8",
  });
const event = JSON.stringify({ event: "pre_bash", session: "s", cwd: repo, command });
const long = JSON.stringify({
  hookSpecificOutput: {
    permissionDecision: "deny",
    permissionDecisionReason: `BLOCKED by dcg\n\nReason: reset discards work\n\n${"x".repeat(2000)}\n\nRule: core.git:reset-hard\n\napprove it with: dcg allow-once 123456`,
    ruleId: "core.git:reset-hard",
    packId: "core.git",
  },
});
writeFileSync(binary, `#!/bin/sh\ncat >/dev/null\nprintf '%s' '${long}'\n`, { mode: 0o755 });
result = freehand(event);
assert.equal(result.status, 2, "a denial blocks");
assert.equal(
  result.stderr,
  `Blocked by dcg: reset discards work\nRule: core.git:reset-hard\nUser approval: dcg allow-once 123456\n\n${APPROVAL_HINT}\n`,
);
assert.ok(result.stderr.length < 1000, "the reason fits in what Freehand keeps");
assert.equal(freehand(event, "block-destructive-commands").status, 0, "session toggle");
for (const bad of ["not json", "null", JSON.stringify({ cwd: repo })]) {
  result = freehand(bad);
  assert.equal(result.status, 2, "a malformed event blocks");
  assert.equal(result.stderr, `${FAILURE}\n`);
}
writeFileSync(binary, "#!/bin/sh\ncat >/dev/null\n", { mode: 0o755 });
result = freehand(event);
assert.equal(result.status, 0, "an allowed command runs");
assert.equal(result.stderr, "");
rmSync(binary);
assert.equal(freehand(event).stderr, `${FAILURE}\n`, "missing dcg");

// pi: only a bash call with a string command reaches dcg. A read of an env file blocks without it.
type Handler = (event: unknown, ctx: unknown) => Promise<unknown>;
let handler: Handler | undefined;
extension({ on: (_: string, h: Handler) => (handler = h) } as never);
assert.ok(handler);
const call = (toolName: string, input: unknown) => handler!({ toolName, input }, { cwd: tmp });
assert.equal(await call("read", { command: "rm -rf /" }), undefined);
assert.equal(await call("bash", { command: 1 }), undefined);
for (const path of [
  ".env",
  "/x/.env",
  "prod.env",
  ".env.local",
  ".env.example.local",
  ".env:1-5",
  "@.env.local",
  "a b/.env",
  "app/.env; app/.env.example",
  ".env; package.json",
  "package.json, .env:1-5",
  "config/*.{env,yaml}",
])
  for (const tool of ["read", "grep"])
    assert.deepEqual(await call(tool, { path }), { block: true, reason: ENV_FILE }, path);
for (const path of [
  ".env.example",
  ".env.schema",
  "/x/.env.example:1-5",
  ".envrc",
  "env.ts",
  "x.env/a.ts",
  "a b/.env.example",
  ".env.example; package.json",
])
  assert.equal(await call("read", { path }), undefined, path);
for (const glob of [
  ".env",
  "*.env",
  "**/.env.*",
  ".env*",
  "{.env,.env.local}",
  "*.{env,yaml}",
  "{a,{b,.env}}",
])
  assert.deepEqual(await call("grep", { pattern: "KEY", glob }), { block: true, reason: ENV_FILE });
for (const glob of ["!.env", "!*.{env,yaml}", "*.{ts,yaml}", ".env.example"])
  assert.equal(await call("grep", { pattern: "KEY", glob }), undefined, glob);

// The installed dcg.
if (existsSync(DCG)) {
  const reason = await check("git reset --hard HEAD~1", nodeIo(tmp));
  assert.ok(reason, "dcg denies git reset --hard");
  assert.match(reason, /core\.git:reset-hard/);
  assert.match(reason, /dcg allow-once \d{6}\b/);
  assert.equal(await check("ls -la", nodeIo(tmp)), undefined);
  assert.equal(
    await check("git -C /any/repository rev-parse --show-toplevel", nodeIo(tmp)),
    undefined,
  );
  // The env-files pack of this repository, not the installed one.
  const packs = new URL("../../../../dot_config/dcg/packs/env-files.yaml", import.meta.url)
    .pathname;
  const config = join(tmp, "dcg.toml");
  writeFileSync(config, `[packs]\nenabled = []\ncustom_paths = [${JSON.stringify(packs)}]\n`);
  for (const [decision, commands] of Object.entries(ENV_COMMANDS))
    for (const command of commands) {
      const args = ["test", "--dialect", "posix", "--format", "json", "--config", config, command];
      const run = spawnSync(DCG, args, { cwd: tmp, encoding: "utf8" });
      assert.equal(JSON.parse(run.stdout).decision, decision, command);
    }
  // dcg allows a payload over its 256 KiB limit unless DCG_FAIL_CLOSED is set.
  const oversized = `echo ${"a".repeat(300_000)}`;
  assert.ok(await check(oversized, nodeIo(tmp)), "an oversized command blocks");
  for (const input of [
    JSON.stringify({ tool_name: "Bash", tool_input: { command: oversized }, cwd: tmp }),
    "not json",
  ]) {
    const guard = spawnSync("sh", [new URL("../guard.sh", import.meta.url).pathname], {
      cwd: tmp,
      input,
      encoding: "utf8",
    });
    assert.match(guard.stdout, /"permissionDecision":"deny"/, "guard.sh blocks an unread payload");
  }
  process.env.AGENT_HOOKS_DISABLE = "block-destructive-commands";
  assert.equal(await call("bash", { command: "git reset --hard HEAD~1" }), undefined);
  delete process.env.AGENT_HOOKS_DISABLE;
  const blocked = (await call("bash", { command: "git reset --hard HEAD~1" })) as {
    block: boolean;
    reason: string;
  };
  assert.equal(blocked.block, true);
  assert.match(blocked.reason, /core\.git:reset-hard/);
  assert.match(blocked.reason, /dcg allow-once \d{6}\b/);
  assert.ok(blocked.reason.endsWith(APPROVAL_HINT), "pi adds the approval hint");
  const real = freehand(
    JSON.stringify({ cwd: tmp, command: "git reset --hard HEAD~1" }),
    "",
    process.env.HOME,
  );
  assert.equal(real.status, 2, "Freehand blocks git reset --hard");
  assert.match(
    real.stderr,
    /^Blocked by dcg: .*\nRule: core\.git:reset-hard\nUser approval: dcg allow-once \d{6}\n/,
  );
  assert.ok(real.stderr.length < 1000);

  // pi dialog: the first denial goes to the agent, a retry asks, only in the
  // TUI, and only for a confirmable denial.
  let asked = 0;
  const dialog = (mode: string, answer: boolean, cmd = "git reset --hard HEAD~1", id = "pi") =>
    handler!(
      { toolName: "bash", input: { command: cmd } },
      {
        cwd: tmp,
        mode,
        sessionManager: { getSessionId: () => id },
        ui: { confirm: async () => (asked++, answer) },
      },
    ) as Promise<{ block: boolean; reason: string } | undefined>;
  const first = await dialog("tui", true);
  assert.equal(first?.block, true, "the first denial blocks");
  assert.ok(first?.reason.endsWith(RETRY_HINT), "with the hint");
  assert.equal(asked, 0, "without a dialog");
  assert.equal(await dialog("tui", true), undefined, "a yes on the retry runs the command");
  assert.equal((await dialog("tui", false))?.block, true, "a no blocks");
  assert.equal(asked, 2);
  assert.equal((await dialog("tui", true, undefined, "pi-2"))?.block, true, "another session");
  assert.equal(asked, 2);
  assert.equal((await dialog("rpc", true))?.block, true, "rpc does not ask");
  for (let i = 0; i < 2; i++) {
    assert.equal(
      (await dialog("tui", true, "dcg allowlist add core.git:reset-hard -r x"))?.block,
      true,
      "guardrails does not ask",
    );
  }
  assert.equal(asked, 2);
} else {
  console.log(`skipped: ${DCG} is missing`);
}

console.log("block-destructive-commands: ok");
