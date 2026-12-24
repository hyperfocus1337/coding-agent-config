/**
 * Self-check for ../core.ts and its two adapters: the mod with a stub `on`
 * and `$`, and the pi extension with a stub pi. The `--repo` and `--global`
 * cases run the real git in a temporary repository, with a temporary global
 * config.
 *
 * Run: node test/check.ts, from the hook directory.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { FORMATTERS } from "../../format-code/core.ts";
import { TOOLS } from "../../lint-code/core.ts";
import { CHECKERS } from "../../type-check-code/core.ts";
import {
  command,
  globalFile,
  HOOKS,
  NAMES,
  PARTS,
  status,
  toggle,
  toggleConfig,
  type Config,
  type Git,
  type Scope,
} from "../core.ts";
import { register } from "../hooks/register.ts";
import extension from "../pi.ts";

let failures = 0;
function check(what: string, run: () => void | Promise<void>) {
  return Promise.resolve()
    .then(run)
    .catch((error: unknown) => {
      failures += 1;
      console.error(`FAIL ${what}\n  ${(error as Error).message}`);
    });
}

/** A git config state: [name, on, scope] for each name that it sets. */
const cfg = (...entries: [string, boolean, Scope][]): Config =>
  new Map(entries.map(([name, on, scope]) => [name, { on, scope }]));
/** The names that a git config state sets to false. */
const offIn = (config: Config) => [...config].filter(([, set]) => !set.on).map(([name]) => name);

// --- core.ts ---

await check("block-destructive-commands supports all toggle scopes and status", () => {
  const name = "block-destructive-commands";
  assert.ok(HOOKS.includes(name));
  assert.equal(toggle(undefined, name).value, name);
  assert.equal(toggle(name, name).value, undefined);
  assert.equal(status(name), `hooks off: ${name}`);
  for (const scope of ["repo", "global"] as const) {
    assert.deepEqual(toggleConfig(undefined, name, new Map(), scope).writes, [{ name, on: false }]);
    const off = cfg([name, false, scope]);
    assert.deepEqual(toggleConfig(undefined, name, off, scope).writes, [{ name, on: true }]);
    assert.equal(status(undefined, off), `hooks off: ${name} (${scope})`);
  }
});

await check("a name flips the hook off, then on", () => {
  const off = toggle(undefined, " lint-prose ");
  assert.deepEqual(off, {
    value: "lint-prose",
    text: "lint-prose is off until you quit the agent.",
  });
  assert.deepEqual(toggle(off.value, "lint-prose"), {
    value: undefined,
    text: "lint-prose is on.",
  });
});
await check("a launch value with commas and other names", () =>
  assert.equal(toggle("lint-code,typo", "format-code").value, "lint-code typo format-code"),
);
await check("no argument lists each hook, its formatters, and the scope", () => {
  const { value, text } = toggle(
    "lint-code",
    "",
    cfg(
      ["lint-prose", false, "repo"],
      ["format-code.shfmt", false, "repo"],
      ["type-check-code", false, "global"],
    ),
  );
  assert.equal(value, "lint-code");
  const lines = text.split("\n");
  assert.equal(lines.length, NAMES.length + 1);
  assert.equal(
    lines[0],
    "hooks off: format-code.shfmt (repo), lint-code, lint-prose (repo), type-check-code (global)",
  );
  assert.equal(lines[1], "format-code                 on");
  assert.ok(lines.includes("lint-code                   off  session"));
  assert.ok(lines.includes("lint-prose                  off  repo"));
  assert.ok(lines.includes("  shfmt                     off  repo"));
  assert.ok(lines.includes("type-check-code             off  global"));
  assert.equal(toggle(undefined, "").text.split("\n")[0], "All hooks are on.");
});
await check("all turns every hook off, then on, and keeps other names", () => {
  const off = toggle("typo", "all");
  assert.equal(off.value, ["typo", ...HOOKS].join(" "));
  assert.deepEqual(toggle(off.value, "all"), {
    value: "typo",
    text: "All hooks are on.",
  });
  assert.equal(
    off.text,
    "All hooks are off until you quit the agent. This does not change how a commit is formatted: use --repo for that.",
  );
  assert.equal(
    toggle(undefined, "all", cfg(["format-code", false, "repo"])).text,
    "All hooks are off until you quit the agent.",
  );
  assert.equal(toggle("lint-code", "all").value, undefined);
  assert.match(
    toggle("lint-code", "all", cfg(["lint-prose", false, "repo"])).text,
    /^All hooks are on, but git config turns off lint-prose\./,
  );
});
await check("a hook that git config turns off stays off", () => {
  assert.deepEqual(toggle("lint-code", "lint-prose", cfg(["lint-prose", false, "repo"])), {
    value: "lint-code",
    text: "lint-prose is off for this repository. Use /toggle-hook --repo lint-prose.",
  });
  assert.equal(
    toggle(undefined, "lint-prose", cfg(["lint-prose", false, "global"])).text,
    "lint-prose is off in the global git config. Use /toggle-hook --global lint-prose.",
  );
});
await check("a space can replace the dot of a tool name", () => {
  assert.equal(toggle(undefined, "format-code  shfmt").value, "format-code.shfmt");
  assert.deepEqual(toggleConfig(undefined, "format-code shfmt", new Map(), "repo").writes, [
    { name: "format-code.shfmt", on: false },
  ]);
  assert.ok(toggle(undefined, "lint-code shfmt").text.startsWith("lint-code shfmt is not a hook."));
});
await check("a tool name flips the tool for the session", () => {
  assert.deepEqual(toggle("lint-code", "format-code.shfmt"), {
    value: "lint-code format-code.shfmt",
    text: "format-code.shfmt is off until you quit the agent. This does not change how a commit is formatted: use --repo for that.",
  });
  assert.equal(
    toggle(undefined, "format-code.shfmt", cfg(["format-code", false, "repo"])).text,
    "format-code.shfmt is off until you quit the agent.",
  );
  assert.deepEqual(toggle("format-code.shfmt", "format-code.shfmt"), {
    value: undefined,
    text: "format-code.shfmt is on.",
  });
  assert.ok(
    toggle("format-code.oxfmt", "").text.includes("\n  oxfmt                     off  session\n"),
    "the list shows the tool off for the session",
  );
  assert.equal(
    toggle(undefined, "format-code.shfmt", cfg(["format-code.shfmt", false, "repo"])).text,
    "format-code.shfmt is off for this repository. Use /toggle-hook --repo format-code.shfmt.",
  );
});
await check("a guard has no toggle", () => {
  const { value, text } = toggle(undefined, "enforce-cli-tools");
  assert.equal(value, undefined);
  assert.ok(text.includes("is a guard") && text.includes(".agent-allow"));
});
await check("an unknown name changes nothing", () => {
  const { value, text } = toggle("lint-code", "lint");
  assert.equal(value, "lint-code");
  assert.ok(text.startsWith("lint is not a hook."));
  assert.ok(toggle(undefined, "constructor").text.startsWith("constructor is not a hook."));
});
await check("--repo: a name flips its key, all flips the hooks", () => {
  const none: Config = new Map();
  assert.deepEqual(toggleConfig(undefined, "format-code.shfmt", none, "repo"), {
    writes: [{ name: "format-code.shfmt", on: false }],
    text: "format-code.shfmt is off for this repository.",
  });
  assert.deepEqual(
    toggleConfig(undefined, "lint-prose", cfg(["lint-prose", false, "repo"]), "repo").writes,
    [{ name: "lint-prose", on: true }],
  );
  assert.deepEqual(
    toggleConfig(undefined, "all", none, "repo").writes,
    HOOKS.map((name) => ({ name, on: false })),
  );
  assert.deepEqual(
    toggleConfig(
      undefined,
      "all",
      cfg(["lint-code", false, "repo"], ["format-code.shfmt", false, "repo"]),
      "repo",
    ).writes,
    [{ name: "lint-code", on: true }],
  );
  assert.ok(
    toggleConfig(undefined, "block-secret-commits", none, "repo").text.includes("is a guard"),
  );
  assert.ok(toggleConfig(undefined, "shfmt", none, "repo").text.startsWith("shfmt is not a hook."));
});
await check("--global: a name flips its key", () =>
  assert.deepEqual(toggleConfig(undefined, "format-code", new Map(), "global"), {
    writes: [{ name: "format-code", on: false }],
    text: "format-code is off in the global git config.",
  }),
);
await check("PARTS holds the keys of FORMATTERS in format-code", () => {
  assert.deepEqual(
    // terraform fmt and tofu fmt share a key.
    [...new Set(FORMATTERS.map(({ key }) => key))],
    PARTS.get("format-code"),
  );
});
await check("PARTS holds TOOLS of lint-code", () => {
  assert.deepEqual(TOOLS, PARTS.get("lint-code"));
});
await check("PARTS holds the keys of CHECKERS in type-check-code", () => {
  assert.deepEqual(
    CHECKERS.map(({ key }) => key),
    PARTS.get("type-check-code"),
  );
});
await check("status names only the hooks that are off", () => {
  assert.equal(status(undefined), undefined);
  assert.equal(status("typo"), undefined);
  assert.equal(
    status("lint-prose typo format-code.oxfmt"),
    "hooks off: format-code.oxfmt, lint-prose",
  );
  assert.equal(
    status(
      "lint-prose lint-code",
      cfg(["lint-code", false, "repo"], ["format-code.shfmt", false, "global"]),
    ),
    "hooks off: format-code.shfmt (global), lint-code (repo), lint-prose",
  );
  assert.equal(status(undefined, cfg(["lint-code", true, "global"])), undefined);
});

// --- command, with the real git ---

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "toggle-hook-test."));
const repo = `${tmp}/repo`;
const global = `${tmp}/gitconfig`;
fs.mkdirSync(repo);
fs.writeFileSync(global, "");
// The git config of the person who runs the check stays out.
const env: NodeJS.ProcessEnv = {
  ...process.env,
  GIT_CONFIG_GLOBAL: global,
  GIT_CONFIG_NOSYSTEM: "1",
};
const gitIn =
  (cwd: string, vars = env): Git =>
  async (args) => {
    const ran = spawnSync("git", args, { cwd, env: vars, encoding: "utf8" });
    return ran.error ? undefined : { exitCode: ran.status ?? 1, stdout: ran.stdout };
  };
const inRepo = gitIn(repo);
const local = async (key: string) =>
  (await inRepo(["config", "--local", "--get", key]))?.stdout.trim();
const globalValue = async (key: string) =>
  (await inRepo(["config", "--global", "--get", key]))?.stdout.trim();
await inRepo(["init", "-q"]);

await check("command: --repo writes false, then removes the key", async () => {
  assert.deepEqual(await command("lint-code", "--repo  format-code.shfmt", inRepo), {
    value: "lint-code",
    text: "format-code.shfmt is off for this repository.",
    config: cfg(["format-code.shfmt", false, "repo"]),
  });
  assert.equal(await local("agent-hook.format-code.shfmt"), "false");
  const on = await command("lint-code", "--repo format-code.shfmt", inRepo);
  assert.equal(on.config.size, 0);
  assert.equal(await local("agent-hook.format-code.shfmt"), "");
});
await check("command: --repo all, and a session toggle of a repo hook", async () => {
  assert.deepEqual(offIn((await command(undefined, "--repo all", inRepo)).config), HOOKS);
  const session = await command(undefined, "lint-prose", inRepo);
  assert.equal(session.value, undefined);
  assert.match(session.text, /off for this repository/);
  assert.equal((await command(undefined, "--repo all", inRepo)).config.size, 0);
});
await check("command: a global false gets a true in the repository", async () => {
  fs.writeFileSync(global, '[agent-hook "lint-code"]\n\tenabled = false\n');
  assert.deepEqual(
    (await command(undefined, "", inRepo)).config,
    cfg(["lint-code", false, "global"]),
  );
  const on = await command(undefined, "--repo lint-code", inRepo);
  assert.equal(on.text, "lint-code is on for this repository.");
  assert.deepEqual(offIn(on.config), []);
  assert.equal(await local("agent-hook.lint-code.enabled"), "true");
  fs.writeFileSync(global, "");
  await inRepo(["config", "--unset", "agent-hook.lint-code.enabled"]);
});
await check("command: --repo outside a repository changes nothing", async () => {
  const outside = await command("lint-code", "--repo lint-prose", gitIn(tmp));
  assert.equal(outside.value, "lint-code");
  assert.match(outside.text, /^Not changed: .*--repo needs a git repository\.$/);
});
await check("command: a value that is not a boolean keeps the name on", async () => {
  await inRepo(["config", "agent-hook.lint-prose.enabled", "banana"]);
  assert.equal((await command(undefined, "", inRepo)).config.size, 0);
  await inRepo(["config", "--unset", "agent-hook.lint-prose.enabled"]);
});
await check("command: --global writes false, then removes the key", async () => {
  const key = "agent-hook.format-code.enabled";
  const off = await command(undefined, "--global format-code", inRepo);
  assert.equal(off.text, "format-code is off in the global git config.");
  assert.equal(await globalValue(key), "false");
  assert.equal(status(undefined, off.config), "hooks off: format-code (global)");
  const on = await command(undefined, "--global format-code", inRepo);
  assert.equal(on.text, "format-code is on in the global git config.");
  assert.equal(await globalValue(key), "");
});
/** git in a repository of its own, with a global config of its own. */
const newRepo = async (name: string): Promise<Git> => {
  const dir = `${tmp}/${name}`;
  fs.mkdirSync(dir);
  const git = gitIn(dir, { ...env, GIT_CONFIG_GLOBAL: `${dir}.gitconfig` });
  await git(["init", "-q"]);
  return git;
};
for (const [flag, level] of [
  ["--repo", "--local"],
  ["--global", "--global"],
] as const)
  for (const value of ["false", "true"])
    await check(`command: ${flag} flips a key that git holds twice as ${value}`, async () => {
      const git = await newRepo(`twice${flag}-${value}`);
      for (let i = 0; i < 2; i += 1)
        await git(["config", level, "--add", "agent-hook.lint-prose.enabled", value]);
      const { config } = await command(undefined, `${flag} lint-prose`, git);
      assert.equal(config.get("lint-prose")?.on ?? true, value === "false");
    });
await check("command: a file that the repository includes is the repo scope", async () => {
  const git = await newRepo("including");
  const included = `${tmp}/included`;
  fs.writeFileSync(included, '[agent-hook "lint-prose"]\n\tenabled = false\n');
  await git(["config", "include.path", included]);
  assert.deepEqual((await command(undefined, "", git)).config, cfg(["lint-prose", false, "repo"]));
  // A key of the repository wins over the included file.
  const on = await command(undefined, "--repo lint-prose", git);
  assert.equal(on.text, "lint-prose is on for this repository.");
  assert.deepEqual(on.config, cfg(["lint-prose", true, "repo"]));
});
await check("command: a worktree key is the repo scope", async () => {
  const git = await newRepo("worktree");
  await git(["config", "extensions.worktreeConfig", "true"]);
  await git(["config", "--worktree", "agent-hook.lint-code.enabled", "false"]);
  assert.deepEqual((await command(undefined, "", git)).config, cfg(["lint-code", false, "repo"]));
});
await check("command: --global all ignores a value of the environment", async () => {
  const git = await newRepo("environment");
  await git(["config", "--global", "agent-hook.lint-code.enabled", "false"]);
  const inEnvironment = gitIn(`${tmp}/environment`, {
    ...env,
    GIT_CONFIG_GLOBAL: `${tmp}/environment.gitconfig`,
    GIT_CONFIG_COUNT: "1",
    GIT_CONFIG_KEY_0: "agent-hook.lint-code.enabled",
    GIT_CONFIG_VALUE_0: "true",
  });
  const { text } = await command(undefined, "--global all", inEnvironment);
  assert.equal(text, "All hooks are on in the global git config.");
  assert.deepEqual(offIn((await command(undefined, "", git)).config), []);
});
/** A repository whose global config includes a file that turns lint-code off. */
const newIncluding = async (name: string): Promise<Git> => {
  const git = await newRepo(name);
  const included = `${tmp}/${name}.included`;
  fs.writeFileSync(included, '[agent-hook "lint-code"]\n\tenabled = false\n');
  await git(["config", "--global", "include.path", included]);
  return git;
};
await check("command: --global writes a value that the repository hides", async () => {
  const git = await newIncluding("hidden");
  await git(["config", "agent-hook.lint-code.enabled", "false"]);
  const { text } = await command(undefined, "--global lint-code", git);
  assert.equal(
    text,
    "lint-code is on in the global git config. This repository overrides lint-code: use /toggle-hook --repo.",
  );
  await git(["config", "--unset", "agent-hook.lint-code.enabled"]);
  assert.deepEqual(offIn((await command(undefined, "", git)).config), []);
});
await check("command: a failed write of an explicit value says so", async () => {
  const git = await newIncluding("locked");
  const locked: Git = async (args) =>
    args.at(-1) === "true" ? { exitCode: 255, stdout: "" } : git(args);
  const { text, config } = await command(undefined, "--global lint-code", locked);
  assert.equal(text, "Not changed: git config failed for lint-code.");
  assert.deepEqual(offIn(config), ["lint-code"]);
});
await check(
  "command: --global all reads past a repository value that is not a boolean",
  async () => {
    const git = await newRepo("not-boolean");
    await git(["config", "--global", "agent-hook.lint-code.enabled", "FALSE"]);
    await git(["config", "agent-hook.lint-code.enabled", "banana"]);
    const { text, config } = await command(undefined, "--global all", git);
    assert.equal(text, "All hooks are on in the global git config.");
    assert.deepEqual(offIn(config), []);
  },
);
await check("command: a value that still wins over the write is not a success", async () => {
  const text = "Not changed: another git config value still decides lint-code.";
  // git writes in the first section of the hook, and the include comes after it.
  const git = await newRepo("later-include");
  await git(["config", "--global", "agent-hook.lint-code.ruff", "true"]);
  const included = `${tmp}/later-include.included`;
  fs.writeFileSync(included, '[agent-hook "lint-code"]\n\tenabled = false\n');
  await git(["config", "--global", "include.path", included]);
  const global = await command(undefined, "--global lint-code", git);
  assert.equal(global.text, text);
  assert.deepEqual(offIn(global.config), ["lint-code"]);
  // A worktree key wins over the repository.
  const worktree = await newRepo("worktree-wins");
  await worktree(["config", "extensions.worktreeConfig", "true"]);
  await worktree(["config", "--worktree", "agent-hook.lint-code.enabled", "false"]);
  assert.equal((await command(undefined, "--repo lint-code", worktree)).text, text);
});
await check("command: a write that fails part way gives the state after it", async () => {
  const git = await newRepo("part-way");
  const failing: Git = async (args) =>
    args.includes("agent-hook.lint-prose.enabled") && args.at(-1) === "false"
      ? { exitCode: 255, stdout: "" }
      : git(args);
  const { text, config } = await command(undefined, "--repo all", failing);
  assert.match(text, /^Not changed: git config failed for lint-prose\./);
  assert.deepEqual(offIn(config), ["format-code", "lint-code"]);
});
await check("globalFile: GIT_CONFIG_GLOBAL, else ~/.gitconfig", () => {
  assert.equal(globalFile({ GIT_CONFIG_GLOBAL: "/g", HOME: "/h" }), "/g");
  assert.equal(globalFile({ HOME: "/h" }), "/h/.gitconfig");
  assert.equal(globalFile({}), undefined);
});
await check("command: --global wins over a key in an included file", async () => {
  // The include stands in for ~/.config/git/config, which git reads
  // before ~/.gitconfig.
  const xdg = `${tmp}/xdg-config`;
  fs.writeFileSync(xdg, '[agent-hook "format-code"]\n\tenabled = false\n');
  fs.writeFileSync(global, `[include]\n\tpath = ${xdg}\n`);
  const on = await command(undefined, "--global format-code", inRepo, global);
  assert.equal(on.text, "format-code is on in the global git config.");
  assert.deepEqual(on.config, cfg(["format-code", true, "global"]));
  assert.match(fs.readFileSync(global, "utf8"), /enabled = true/);
  assert.match(fs.readFileSync(xdg, "utf8"), /enabled = false/);
  fs.writeFileSync(global, "");
});
await check("command: --global turns on a key of ~/.config/git/config", async () => {
  // With both files, git config --global reads only ~/.gitconfig.
  const home = `${tmp}/home`;
  const xdg = `${home}/.config/git/config`;
  fs.mkdirSync(path.dirname(xdg), { recursive: true });
  fs.writeFileSync(xdg, '[agent-hook "format-code"]\n\tenabled = false\n');
  fs.writeFileSync(`${home}/.gitconfig`, "[user]\n\tname = acme\n");
  const inHome = gitIn(repo, {
    ...env,
    HOME: home,
    GIT_CONFIG_GLOBAL: undefined,
    XDG_CONFIG_HOME: undefined,
  });
  const on = await command(undefined, "--global format-code", inHome, `${home}/.gitconfig`);
  assert.equal(on.text, "format-code is on in the global git config.");
  assert.deepEqual(on.config, cfg(["format-code", true, "global"]));
  assert.match(fs.readFileSync(xdg, "utf8"), /enabled = false/);
});
await check("command: --global names a repository key that overrides it", async () => {
  await inRepo(["config", "--local", "agent-hook.lint-code.enabled", "true"]);
  const off = await command(undefined, "--global lint-code", inRepo);
  assert.equal(
    off.text,
    "lint-code is off in the global git config. This repository overrides lint-code: use /toggle-hook --repo.",
  );
  assert.equal(await globalValue("agent-hook.lint-code.enabled"), "false");
  await command(undefined, "--global lint-code", inRepo);
  assert.equal(await globalValue("agent-hook.lint-code.enabled"), "");
  await inRepo(["config", "--unset", "agent-hook.lint-code.enabled"]);
});

// --- hooks/register.ts, with a stub on and $ ---

type Hook = (...args: unknown[]) => Promise<unknown>;
const hooks = new Map<string, Hook>();
register(
  ((event: string, ...rest: unknown[]) => hooks.set(event, rest.at(-1) as Hook)) as never,
  {} as never,
);
const vars = new Map<string, string>();
const commands: { name: string }[] = [];
const statuses: (string | undefined)[] = [];
const stub$ = {
  command: {
    register: async (spec: { name: string }) => void commands.push(spec),
  },
  env: {
    get: async (name: string) => vars.get(name),
    set: async (name: string, value: string | undefined) => {
      if (value === undefined) vars.delete(name);
      else vars.set(name, value);
      return {};
    },
  },
  // $.process.run runs in the session folder, here the test repository.
  process: {
    run: async (argv: string[]) => {
      const ran = await inRepo(argv.slice(1));
      if (!ran) throw new Error("git did not start");
      return ran;
    },
  },
  ui: { status: (text: string | undefined) => void statuses.push(text) },
};
const run = (args: string) => hooks.get("command.run")?.(stub$, { command: "toggle-hook", args });

await check("mod: session.start registers the command", async () => {
  vars.set("AGENT_HOOKS_DISABLE", "lint-code");
  await hooks.get("session.start")?.(stub$, {}, async () => ({}));
  assert.equal(commands[0]?.name, "toggle-hook");
  assert.equal(statuses.at(-1), "hooks off: lint-code");
});
await check("mod: the command sets the variable and the status", async () => {
  assert.deepEqual(await run("lint-code"), { text: "lint-code is on." });
  assert.equal(vars.has("AGENT_HOOKS_DISABLE"), false);
  assert.equal(statuses.at(-1), undefined);
  await run("lint-prose");
  assert.equal(vars.get("AGENT_HOOKS_DISABLE"), "lint-prose");
  assert.equal(statuses.at(-1), "hooks off: lint-prose");
});
await check("mod: --repo writes git config and the status", async () => {
  assert.deepEqual(await run("--repo lint-code"), {
    text: "lint-code is off for this repository.",
  });
  assert.equal(await local("agent-hook.lint-code.enabled"), "false");
  assert.equal(statuses.at(-1), "hooks off: lint-code (repo), lint-prose");
  await run("--repo lint-code");
  assert.equal(statuses.at(-1), "hooks off: lint-prose");
});
await check("mod: completes the word at the cursor, after the command", async () => {
  const engine = { text: "engine-row" };
  const complete = async (text: string) => {
    const start = text.search(/\S*$/);
    const e = { text, cursor: text.length, token: text.slice(start), start };
    const result = (await hooks.get("prompt.autocomplete")?.(stub$, e, async () => ({
      suggestions: [engine],
    }))) as { suggestions: { text: string }[] };
    assert.equal(result.suggestions[0], engine);
    return result.suggestions.slice(1).map((row) => row.text);
  };
  assert.deepEqual(await complete("/toggle-hook type"), [
    "type-check-code",
    "type-check-code.tsc",
    "type-check-code.pyrefly",
    "type-check-code.go-vet",
  ]);
  assert.deepEqual(await complete("/toggle-hook --repo pyre"), ["type-check-code.pyrefly"]);
  assert.deepEqual(await complete("/toggle-hook --r"), ["--repo"]);
  assert.deepEqual(await complete("/toggle-hook --repo SHFMT"), ["format-code.shfmt"]);
  assert.deepEqual(await complete("/toggle-hook  --global   destructive"), [
    "block-destructive-commands",
  ]);
  assert.deepEqual(await complete("/toggle-hook shfmt"), ["format-code.shfmt"]);
  assert.deepEqual(await complete("/toggle-hook lint-code lint"), []);
  assert.deepEqual(await complete("/other type"), []);
  assert.deepEqual(await complete("/toggle-hook"), []);
});
await check("mod: a denied write says so", async () => {
  stub$.env.set = async () => ({ deny: "policy" }) as never;
  assert.deepEqual(await run("lint-code"), { text: "Not changed: policy" });
  // --repo does not write the variable.
  assert.deepEqual(await run("--repo lint-code"), {
    text: "lint-code is off for this repository.",
  });
  assert.equal(statuses.at(-1), "hooks off: lint-code (repo), lint-prose");
  await run("--repo lint-code");
});

// --- pi.ts, with a stub pi ---

delete process.env.AGENT_HOOKS_DISABLE;
type Command = {
  getArgumentCompletions: (prefix: string) => { value: string }[];
  handler: (args: string, ctx: unknown) => Promise<void>;
};
let command_: Command | undefined;
let start: ((event: unknown, ctx: unknown) => Promise<void>) | undefined;
const notes: string[] = [];
const piStatus: (string | undefined)[] = [];
const ctx = {
  cwd: repo,
  ui: {
    notify: (text: string) => void notes.push(text),
    setStatus: (_key: string, text: string | undefined) => void piStatus.push(text),
  },
};
extension({
  on: (_name: string, handler: typeof start) => (start = handler),
  registerCommand: (_name: string, options: Command) => (command_ = options),
} as never);

// pi.ts runs git with the environment of the process.
process.env.GIT_CONFIG_GLOBAL = global;
process.env.GIT_CONFIG_NOSYSTEM = "1";
await check("pi.ts: the command sets process.env and the status", async () => {
  await start?.({}, ctx);
  assert.equal(piStatus.at(-1), undefined);
  await command_?.handler("type-check-code", ctx);
  assert.equal(process.env.AGENT_HOOKS_DISABLE, "type-check-code");
  assert.equal(notes.at(-1), "type-check-code is off until you quit the agent.");
  assert.equal(piStatus.at(-1), "hooks off: type-check-code");
  await command_?.handler("type-check-code", ctx);
  assert.equal("AGENT_HOOKS_DISABLE" in process.env, false);
});
await check("pi.ts: --repo writes git config and the status", async () => {
  await command_?.handler("--repo format-code.terraform", ctx);
  assert.equal(notes.at(-1), "format-code.terraform is off for this repository.");
  assert.equal(piStatus.at(-1), "hooks off: format-code.terraform (repo)");
  await start?.({}, ctx);
  assert.equal(piStatus.at(-1), "hooks off: format-code.terraform (repo)");
  await command_?.handler("--repo format-code.terraform", ctx);
  assert.equal(piStatus.at(-1), undefined);
});
await check("pi.ts: completes --repo, the hook names, and all", () => {
  const complete = (prefix: string) =>
    command_?.getArgumentCompletions(prefix).map((item) => item.value);
  assert.deepEqual(complete("type"), [
    "type-check-code",
    "type-check-code.tsc",
    "type-check-code.pyrefly",
    "type-check-code.go-vet",
  ]);
  assert.ok(complete(" a")?.includes("all"));
  assert.deepEqual(complete(""), ["--repo", "--global", ...NAMES, "all"]);
  assert.deepEqual(complete("--global format-code.ox"), ["--global format-code.oxfmt"]);
  assert.deepEqual(complete("oxf"), ["format-code.oxfmt"]);
  assert.deepEqual(
    complete("--repo d"),
    NAMES.filter((name) => name.includes("d")).map((name) => `--repo ${name}`),
  );
  assert.deepEqual(complete("--repo destructive"), ["--repo block-destructive-commands"]);
  assert.deepEqual(complete("--global   DESTRUCTIVE"), ["--global block-destructive-commands"]);
  assert.deepEqual(complete("destructive"), ["block-destructive-commands"]);
  assert.deepEqual(complete("--repo SHFMT"), ["--repo format-code.shfmt"]);
  assert.deepEqual(complete("--repo no-such-hook"), []);
  assert.deepEqual(complete("--repository"), []);
  assert.deepEqual(complete("--repo format-code."), [
    "--repo format-code.oxfmt",
    "--repo format-code.org-tables",
    "--repo format-code.terraform",
    "--repo format-code.shfmt",
    "--repo format-code.ruff",
    "--repo format-code.gofmt",
  ]);
});

fs.rmSync(tmp, { recursive: true, force: true });

if (failures) {
  console.error(`${failures} failed`);
  process.exitCode = 1;
} else console.log("all pass");
