/**
 * Self-check for ../core.ts and its three adapters: the mod with a stub $,
 * the pi extension with a stub pi, and command.ts as a child process.
 *
 * Run: node test/check.ts, from the hook directory.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { allowList, parseRules, suggest, violation } from "../core.ts";
import { register } from "../hooks/register.ts";
import extension from "../pi.ts";

const hook = path.dirname(import.meta.dirname);
const rules = parseRules(fs.readFileSync(path.join(hook, "rules"), "utf8"));
const none = new Set<string>();

let failures = 0;
async function check(what: string, run: () => void | Promise<void>) {
  try {
    await run();
  } catch (error) {
    failures += 1;
    console.error(`FAIL ${what}\n  ${(error as Error).message}`);
  }
}

const blocks = (line: string) =>
  check(`blocks ${JSON.stringify(line)}`, () => assert.ok(violation(line, rules, none)));
const allows = (line: string) =>
  check(`allows ${JSON.stringify(line)}`, () =>
    assert.equal(violation(line, rules, none), undefined),
  );

// The shipped rules file parses whole: a lost last line is enforcement
// disappearing with no error anywhere.
await check("rules: 2 parsed", () => assert.equal(rules.length, 2));

// A banned tool in command position blocks.
for (const line of [
  "npm i",
  "sudo npm ci",
  "CI=1 npm run build",
  "timeout 30 npm ci",
  "/usr/local/bin/npm i",
  "cd web && yarn add lodash",
  "yarn",
  "(cd web && npm i)",
  "{ npm i; }",
  "echo $(npm bin)",
  "echo `npm bin`",
  "PATH=$(npm bin):$PATH",
  "cd x\nnpm i",
  // After a shell keyword, and in a function body.
  "if npm i; then echo ok; fi",
  "if true; then npm i; else yarn; fi",
  "while ! npm ci; do sleep 1; done",
  "for d in a b; do npm i; done",
  "time -p npm ci",
  "time (npm ci)",
  "time -p (npm ci)",
  "env time npm ci",
  "timeout 10 time -p npm ci",
  "if(npm ci); then echo ok; fi",
  "f() { npm i; }; f",
  "function f { npm i; }; f",
  'case "$x" in a) npm i ;; esac',
  // The value of a wrapper flag is not the command.
  "sudo -u root npm i",
  "sudo -Eu root npm i",
  "timeout -s KILL 30 npm ci",
  "timeout --signal KILL 30 npm ci",
  "ls | xargs -I {} npm view {}",
  "/usr/bin/sudo npm i",
  "corepack npm i",
  "caffeinate -i npm ci",
  // Quotes and backslashes in the name.
  '"npm" i',
  "n\\pm i",
  "\\npm i",
  "cd x && \\\nnpm i",
  // Redirections before and after the name.
  ">log npm i",
  "2>/dev/null npm i",
  "&>log npm i",
  "npm>log",
  // A substitution runs in double quotes, in ${...} and in <(...).
  'echo "bin: $(npm bin)"',
  'echo "bin: `npm bin`"',
  "echo ${x:-$(npm bin)}",
  "echo \"${x:-'$(npm bin)'}\"",
  "diff <(npm ls) old",
  // A string or a heredoc that a shell runs.
  "bash -c 'npm i'",
  'bash -euo pipefail -c "cd web && npm i"',
  "eval 'npm i'",
  "bash <<'EOF'\nnpm i\nEOF",
  "bash -o errexit -c 'npm i'",
  "bash --rcfile /dev/null -c 'npm i'",
  "bash -s -- arg <<'EOF'\nnpm i\nEOF",
  "bash </dev/null <<'EOF'\nnpm i\nEOF",
  "cat <<EOF | bash\nnpm i\nEOF",
  "cat <<'EOF' |& sudo bash -s x\nnpm i\nEOF",
  "zsh -oerrexit -c 'npm i'",
  "zsh -O -c 'npm i'",
  "bash -oe pipefail -c 'npm i'",
  "bash 3<<'EOF' <&3\nnpm i\nEOF",
  "bash <<'EOF' 3<&0 </dev/null 0<&3-\nnpm i\nEOF",
  "bash -s '3'<<'EOF'\nnpm i\nEOF",
  "bash -s \\3<<'EOF'\nnpm i\nEOF",
  "/bin/cat <<'EOF' | bash\nnpm i\nEOF",
  "env cat <<'EOF' | bash\nnpm i\nEOF",
  "cat <<'EOF' 3>&1 >out 1>&3 | bash\nnpm i\nEOF",
  "cat <<'EOF' 2>&1 | bash\nnpm i\nEOF",
  "cat <<'EOF' | # note\nnpm i\nEOF\n\nbash",
  // Text that a naive scan reads as the start of a quote or a heredoc.
  "# don't\nnpm i # it's",
  "cat <<<'x'\nnpm i",
  "echo \"<<'EOF'\"\nnpm i",
  "cat > f <<'END-1'\ntext\nEND-1\nnpm i",
  "cat > f <<EOF\nit's\nEOF\nnpm i # it's",
  "echo $((1 << n))\nnpm i",
  // A substitution in arithmetic, and a subshell that only looks like arithmetic.
  "echo $((1 + $(npm root | wc -l)))",
  "((n++)); npm i",
  "echo $((npm i); ls)",
  "((npm i); ls)",
  "echo $((echo '))'; npm i) )",
  // dash has no ((...)) command, and sh can be dash: two subshells.
  "dash -c '((npm ci))'",
  "sh -c '((npm ci))'",
  "dash <<'EOF'\n((npm ci))\nEOF",
  "dash -c 'eval \"((npm ci))\"'",
])
  await blocks(line);

// A banned name as an argument, as text, or inside a quoted string allows.
for (const line of [
  "pnpm i",
  "rg npm",
  "git commit -m 'switch to npm'",
  "cat package-lock.json",
  "npmrc-check",
  "git commit -m 'fix; npm bump'",
  'echo "a && npm i"',
  'echo "a \\" && npm i"',
  "echo a \\; npm",
  "echo ok # then; npm i",
  // A lookup runs nothing.
  "command -v npm",
  // A word on a continued line is an argument.
  "brew uninstall \\\n  yarn",
  "echo x >npm",
  // Words in an array, a pattern of a case arm, and a regex.
  "tools=(npm yarn); echo ok",
  'case "$x" in npm | yarn) echo js ;; yarn) echo y ;; (npm) echo n ;; esac',
  "[[ $x =~ ^(npm|yarn)$ ]] && echo js",
  "bash run.sh -c npm",
  "bash -- -c npm",
  "ls !(npm|yarn)",
  "case $x in !(npm|yarn)) echo js ;; esac",
  // Text that does not reach the shell, or that single quotes keep literal.
  "bash <<'EOF' </dev/null\nnpm i\nEOF",
  "bash 3<<'EOF' </dev/null\nnpm i\nEOF",
  "cat <<'EOF' | bash run.sh\nnpm i\nEOF",
  "cat <<'EOF' || bash\nnpm i\nEOF",
  "zsh -onoexec run.sh -c npm",
  "bash <&3 3<<'EOF'\nnpm i\nEOF",
  "bash -s 3<<'EOF'\nnpm i\nEOF",
  "cat run.sh <<'EOF' | bash\nnpm i\nEOF",
  "cat <<'EOF' >out | bash\nnpm i\nEOF",
  "cat <<'EOF' >&2 | bash\nnpm i\nEOF",
  "cat <<'EOF' &>out | bash\nnpm i\nEOF",
  "cat <<'EOF' |\nnpm i\nEOF\necho x\nbash",
  "echo ${x:-'$(npm bin)'}",
  "sudo -u npm ls",
  // A variable in arithmetic.
  "exit $((npm != 0))",
  'echo "$((npm + (npm * 2)))"',
  "((npm > 0)) && ls",
  "if ((npm)); then ls; fi",
  "bash -c '((npm > 0))'",
  "dash -c 'exit $((npm != 0))'",
])
  await allows(line);

// A quoted-delimiter heredoc body is text; an unquoted one can run $(...).
await allows("cat > f <<'EOF'\nnever `npm` or `yarn`, it's slow\nEOF");
await allows('cat > f <<"EOF"\n`npm i`\nEOF');
await allows("cat > f <<\\EOF\n`npm i`\nEOF");
await allows("cat > f <<-'EOF'\n\t`npm i`\n\tEOF");
await blocks("cat > f <<'EOF'\ntext\nEOF\nnpm i");
await blocks("cat > f <<EOF\n$(npm bin)\nEOF");
await allows("cat > f <<EOF\nfirst; npm i\n(npm)\nEOF");
await allows("cat > a <<'A' > b <<'B'\nnpm i\nA\nnpm i\nB\necho ok");
await allows("git commit -m \"$(cat <<'EOF'\nfix: don't run (npm; a \"b\nnpm i\nEOF\n)\"");
await blocks("git commit -m \"$(cat <<'EOF'\nit's (text\nEOF\n)\" && npm i");

// The suggestion swaps a whole word only, and skips multi-line commands.
for (const [line, expected] of [
  ["npm i", "pnpm i"],
  ["pnpm i && npm ci", "pnpm i && pnpm ci"],
  ["/usr/local/bin/npm i", "/usr/local/bin/pnpm i"],
  ["cd x\nnpm i", ""],
  // Each place where a banned tool runs.
  [
    "npm config get registry; npm config get cache",
    "pnpm config get registry; pnpm config get cache",
  ],
  ["npm i && yarn build", "pnpm i && pnpm build"],
  ['echo "$(npm bin)" `npm root`', 'echo "$(pnpm bin)" `pnpm root`'],
  [`bash -c "echo \\"npm\\"; npm i" && 'npm' ci`, `bash -c "echo \\"npm\\"; pnpm i" && 'pnpm' ci`],
  // An argument, a path, a quoted text and a comment stay.
  ["cd npm && npm i", "cd npm && pnpm i"],
  ["npm test; npm=$?; exit $((npm != 0))", "pnpm test; npm=$?; exit $((npm != 0))"],
  ["sudo -u npm npm i npm", "sudo -u npm pnpm i npm"],
  ["/opt/npm/bin/npm i ./npm", "/opt/npm/bin/pnpm i ./npm"],
  [
    "git commit -m 'drop npm; npm i' && npm i # npm",
    "git commit -m 'drop npm; npm i' && pnpm i # npm",
  ],
  // The name is not in the line as one word, so no suggestion can remove it.
  ['n"p"m i && npm ci', ""],
] as const)
  await check(`suggest ${JSON.stringify(line)}`, () =>
    assert.equal(suggest(line, rules, none), expected),
  );

// The hook must not block its own suggestion.
for (const { tool } of rules)
  for (const line of [`${tool} a; ${tool} b`, `cd ${tool} && (${tool} i) | xargs ${tool}`])
    await check(`allows its suggestion for ${JSON.stringify(line)}`, () => {
      const suggested = suggest(line, rules, none);
      assert.ok(suggested);
      assert.equal(violation(suggested, rules, none), undefined);
    });
await check("suggest: nothing for a line that takes too long to read again", () => {
  const line = `${"npm i; yarn; ".repeat(100)}echo ${"x".repeat(100_000)}`;
  assert.equal(suggest(line, rules, none), "");
  assert.ok(violation(line, rules, none));
});
await check("suggest: leaves an allowlisted tool", () =>
  assert.equal(suggest("npm i && yarn", rules, new Set(["yarn"])), "pnpm i && yarn"),
);
await check("suggest: nothing for a quoted name with a multi-word replacement", () =>
  assert.equal(suggest('"npx" a; npx b', parseRules("npx pnpm dlx"), none), ""),
);
await check("suggest: a multi-word replacement at each place", () =>
  assert.equal(
    suggest("sudo -u npx npx a; npx b", parseRules("npx pnpm dlx"), none),
    "sudo -u npx pnpm dlx a; pnpm dlx b",
  ),
);

// The rule comes back whole, multi-word replacements intact.
await check("maps npm to pnpm", () =>
  assert.deepEqual(violation("npm i", rules, none), {
    tool: "npm",
    replacement: "pnpm",
  }),
);
await check("maps npx to pnpm dlx", () =>
  assert.deepEqual(violation("npx create-vite app", parseRules("npx\tpnpm dlx\n"), none), {
    tool: "npx",
    replacement: "pnpm dlx",
  }),
);

// An allowlisted tool allows again; only the named tool is exempt.
await check("allowlist: file and env", () => {
  const allowed = allowList("# why\nnpm # client repo\n", "bun:deno");
  assert.deepEqual([...allowed], ["npm", "bun", "deno"]);
  assert.equal(violation("npm i", rules, allowed), undefined);
  assert.ok(violation("yarn add lodash", rules, allowed));
});

// A scratch repo with an allowlist file, for the adapters.
const repo = fs.mkdtempSync(path.join(os.tmpdir(), "enforce-cli-tools-"));
fs.writeFileSync(path.join(repo, ".agent-allow-cli-tools"), "yarn\n");

// command.ts: exit 2 with the message on stderr, exit 0 and silence otherwise.
const runCommand = (command: string) =>
  spawnSync(process.execPath, [path.join(hook, "command.ts")], {
    input: JSON.stringify({ cwd: repo, tool_input: { command } }),
    encoding: "utf8",
    env: { ...process.env, CLAUDE_PROJECT_DIR: "", AGENT_ALLOW_CLI_TOOLS: "" },
  });
await check("command.ts: blocks npm", () => {
  const ran = runCommand("npm i");
  assert.equal(ran.status, 2);
  assert.match(ran.stderr, /use `pnpm` instead[\s\S]*suggested: pnpm i/);
  assert.equal(ran.stdout, "");
});
await check("command.ts: allows yarn through the repo allowlist", () => {
  const ran = runCommand("yarn add x");
  assert.equal(ran.status, 0);
  assert.equal(ran.stderr + ran.stdout, "");
});

// pi.ts: a stub pi that keeps the tool_call handler.
type Handler = (event: unknown, ctx: unknown) => unknown;
let piHandler: Handler | undefined;
extension({
  on: (name: string, handler: Handler) => {
    if (name === "tool_call") piHandler = handler;
  },
} as never);
const piCall = (toolName: string, command: string, trusted?: boolean) =>
  piHandler?.(
    { toolName, input: { command } },
    { cwd: repo, ...(trusted === undefined ? {} : { isProjectTrusted: () => trusted }) },
  );
await check("pi.ts: blocks npm with the message", () => {
  const result = piCall("bash", "npm i") as { block: boolean; reason: string };
  assert.equal(result.block, true);
  assert.match(result.reason, new RegExp(`${repo}/.agent-allow-cli-tools`));
  assert.match(result.reason, /--git-path info\/exclude/);
});
await check("pi.ts: allows yarn, and other tools", () => {
  assert.equal(piCall("bash", "yarn add x"), undefined);
  assert.equal(piCall("read", "npm i"), undefined);
});
await check("pi.ts: the allow file counts only in a project that pi trusts", () => {
  assert.equal(piCall("bash", "yarn add x", true), undefined);
  const result = piCall("bash", "yarn add x", false) as { block: boolean; reason: string };
  assert.equal(result.block, true);
  assert.match(result.reason, /does not trust this project/);
});

// hooks/register.ts: a stub $ over the real files, and a next that passes.
type Hook = (...args: unknown[]) => Promise<unknown>;
let modHook: Hook | undefined;
let modTools: unknown;
register(
  ((_event: string, matcher: { tool: unknown }, hook: Hook) => {
    modHook = hook;
    modTools = matcher.tool;
  }) as never,
  {} as never,
);
const stub$ = {
  session: { root: async () => repo },
  plugin: { root: hook },
  fs: { read: async (file: string) => fs.readFileSync(file, "utf8") },
  env: { get: async () => undefined },
};
const passed = { ran: true };
const modCall = (command: string) =>
  modHook?.(stub$, { tool: "Bash", command }, async () => passed);
await check("register.ts: denies npm", async () => {
  const result = (await modCall("npm i")) as { deny: string };
  assert.match(result.deny, /use `pnpm` instead/);
});
await check("register.ts: hears Monitor, and passes a watch with no command", async () => {
  assert.deepEqual(modTools, ["Bash", "Monitor"]);
  assert.equal(await modHook?.(stub$, { tool: "Monitor" }, async () => passed), passed);
});
await check("register.ts: passes yarn through the repo allowlist", async () =>
  assert.equal(await modCall("yarn add x"), passed),
);

fs.rmSync(repo, { recursive: true });
if (failures) {
  console.error(`${failures} failed`);
  process.exitCode = 1;
} else console.log("all pass");
