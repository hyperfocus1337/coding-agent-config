/**
 * The toggle-hook logic: `/toggle-hook <hook>` turns a supported hook, or one
 * tool of it such as `format-code.oxfmt`, off or on until you quit the agent,
 * and `/toggle-hook --repo <hook>` or `--global <hook>` turns it off or on in
 * git config, across sessions. The session state is AGENT_HOOKS_DISABLE, a
 * list of hook and tool names in the agent's own environment. The git config
 * state is agent-hook.<hook>.enabled, and agent-hook.<hook>.<tool> for
 * one tool of a hook, in the repository or in the global config. Each
 * hook in HOOKS reads both on each run. The adapters read and write the
 * variable, and pass in a git function.
 *
 * Adapters: hooks/register.ts (Claude Code), pi.ts (pi and omp). Codex has no
 * extension commands, so set the variable when you start it, or run git
 * config yourself. docs/usage/settings.md.
 */

/** The hooks that read AGENT_HOOKS_DISABLE, in the order the list shows. */
export const HOOKS = [
  "format-code",
  "lint-code",
  "lint-prose",
  "type-check-code",
  "block-destructive-commands",
];

/**
 * The tools of a hook that have their own toggle, so that
 * `format-code.shfmt` turns off one formatter. The same keys are in
 * FORMATTERS in format-code/core.ts, TOOLS in lint-code/core.ts, and
 * CHECKERS in type-check-code/core.ts, and test/check.ts keeps them the same.
 */
export const PARTS = new Map([
  ["format-code", ["oxfmt", "org-tables", "terraform", "shfmt", "ruff", "gofmt"]],
  [
    "lint-code",
    [
      "ruff",
      "oxlint",
      "shellcheck",
      "yamllint",
      "ansible-lint",
      "tflint",
      "rumdl",
      "awk",
      "doc-refs",
      "typos",
    ],
  ],
  ["type-check-code", ["tsc", "pyrefly", "go-vet"]],
]);

/** The names that a toggle takes: each hook, then its tools. */
export const NAMES = HOOKS.flatMap((hook) => [
  hook,
  ...(PARTS.get(hook) ?? []).map((part) => `${hook}.${part}`),
]);

/**
 * The completions of one word of the argument: after a scope flag, the names
 * and `all`; else also the flags. A choice matches when it holds `query`
 * anywhere, without case sensitivity.
 */
export function choices(query: string, flag?: string): string[] {
  const all = [...(flag ? [] : ["--repo", "--global"]), ...NAMES, "all"];
  return all.filter((choice) => choice.includes(query.toLowerCase()));
}

/**
 * The guards have no toggle: what to use in place of one. A Map, so that a
 * name such as `constructor` does not find an Object.prototype property.
 */
const GUARDS = new Map([
  ["enforce-cli-tools", "Use .agent-allow-cli-tools in the repo."],
  [
    "block-commit-attribution",
    "Remove the trailer from the commit message, or commit with the identity of the user.",
  ],
  ["block-secret-commits", "Use .agent-allow-secrets in the repo."],
]);

/** Runs git in the session folder: the exit code and stdout, or undefined. */
export type Git = (args: string[]) => Promise<{ exitCode: number; stdout: string } | undefined>;

/**
 * Where git config sets a key: the repository, or a file outside it, such as
 * ~/.gitconfig or ~/.config/git/config.
 */
export type Scope = "repo" | "global";

/**
 * The names that git config sets, as the hooks read them: the value and the
 * scope. A name that is unset, or set to a value that is not a boolean, is
 * not in the map: the hook then keeps its default.
 */
export type Config = Map<string, { on: boolean; scope: Scope }>;

/** The git config key of a name of NAMES. */
const key = (name: string) =>
  name.includes(".") ? `agent-hook.${name}` : `agent-hook.${name}.enabled`;

/** Whether git config leaves a name on: its value, else on. */
const gitOn = (name: string, config: Config) => config.get(name)?.on ?? true;

/** The scope where git config turns a name off, else undefined. */
function moved(name: string, config: Config): Scope | undefined {
  const set = config.get(name);
  return set && !set.on ? set.scope : undefined;
}

/** The text for a scope: "for this repository", "in the global git config". */
const where = (scope: Scope) =>
  scope === "repo" ? "for this repository" : "in the global git config";

/** The flag of a scope. */
const flag = (scope: Scope) => (scope === "repo" ? "--repo" : "--global");

/** The names in a AGENT_HOOKS_DISABLE value: space or comma. */
function names(value: string | undefined): string[] {
  return (value ?? "").split(/[\s,]+/).filter(Boolean);
}

/** An extended regular expression that matches each value git reads as a boolean. */
const BOOLEAN = `^(${"true|yes|on|false|no|off".replace(/[a-z]/g, (c) => `[${c}${c.toUpperCase()}]`)}|[-+]?[0-9]+[kKmMgG]?)?$`;

/**
 * The git config of the session folder for each name of NAMES: `config` as
 * the hooks read it, and `global` with only the values outside the repository
 * and the environment. One `git config --get-all` for each key gives its
 * values with their git scopes, and the last value wins. The git scopes
 * `local` and `worktree`, also for a file that they include, are the
 * repository.
 */
async function readScopes(git: Git): Promise<{ config: Config; global: Config }> {
  const values = await Promise.all(
    NAMES.map(async (name) => {
      const argv = ["config", "--show-scope", "--type=bool", "--get-all", key(name)];
      const all = await git(argv);
      // Git exits 128 when one value is not a boolean. The hooks then keep
      // their default, but the other values still decide a global flip.
      return all?.exitCode === 128
        ? { valid: false, ran: await git([...argv, BOOLEAN]) }
        : { valid: true, ran: all };
    }),
  );
  const config: Config = new Map();
  const global: Config = new Map();
  NAMES.forEach((name, i) => {
    // One `<scope>\t<value>` line for each value.
    const { valid, ran } = values[i] ?? {};
    for (const line of ran?.stdout.split("\n").filter(Boolean) ?? []) {
      const [from = "", value] = line.split("\t");
      const on = value === "true";
      if (valid)
        config.set(name, { on, scope: /^(local|worktree)$/.test(from) ? "repo" : "global" });
      if (/^(system|global)$/.test(from)) global.set(name, { on, scope: "global" });
    }
  });
  return { config, global };
}

/** The git config of the session folder, as the hooks read it. */
export const readConfig = async (git: Git): Promise<Config> => (await readScopes(git)).config;

/** The name in an argument. A tool can follow its hook after a space: `format-code oxfmt`. */
function nameIn(args: string): string {
  const name = args.trim();
  const dotted = name.replace(/\s+/, ".");
  return NAMES.includes(dotted) ? dotted : name;
}

/** The text for a name that is not a guard and not in `known`. */
function unknown(name: string, known: string[]): string | undefined {
  const guard = GUARDS.get(name);
  if (guard) return `${name} is a guard and has no toggle. ${guard}`;
  if (!known.includes(name)) return `${name} is not a hook. The hooks: ${known.join(", ")}, all.`;
}

/**
 * The state of each name, with the scope that moves it off its default. The
 * first line is a summary, because Claude Code puts `toggle-hook: ` before
 * it, which would move a table row out of its column.
 */
function list(current: string | undefined, config: Config): string {
  const off = names(current);
  const labels = NAMES.map((name) => {
    const [hook = "", part] = name.split(".");
    return part ? `  ${part}` : hook;
  });
  const width = Math.max(...labels.map((label) => label.length));
  const rows = NAMES.map((name, i) => {
    const session = off.includes(name) && gitOn(name, config);
    const scope = session ? "session" : (moved(name, config) ?? "");
    const on = gitOn(name, config) && !session;
    return `${(labels[i] ?? "").padEnd(width)}  ${on ? "on " : "off"}  ${scope}`.trimEnd();
  });
  return [status(current, config) ?? "All hooks are on.", ...rows].join("\n");
}

/**
 * Runs `/toggle-hook <args>` with no `--repo` or `--global`, on the current
 * AGENT_HOOKS_DISABLE and the git config. Returns the new value (undefined:
 * unset the variable) and the text for the user. No argument lists the
 * state of each hook, a name of NAMES flips it, and `all` turns every hook
 * off, or on again when one is off. A name that is not in NAMES, for example
 * one set at launch, stays in the value. The session can only turn a hook off:
 * a hook that git config turns off stays off, and the text names the flag.
 */
export function toggle(
  current: string | undefined,
  args: string,
  config: Config = new Map(),
): { value: string | undefined; text: string } {
  const off = names(current);
  const name = nameIn(args);
  const value = (list: string[]) => list.join(" ") || undefined;
  const same = (text: string) => ({ value: current, text });
  if (!name) return same(list(current, config));
  // format-staged-files drops the session state, so only git config reaches it.
  const commit = gitOn("format-code", config)
    ? " This does not change how a commit is formatted: use --repo for that."
    : "";
  if (name === "all") {
    const others = off.filter((hook) => !HOOKS.includes(hook));
    const still = HOOKS.filter((hook) => moved(hook, config));
    return HOOKS.some((hook) => off.includes(hook))
      ? {
          value: value(others),
          text: still.length
            ? `All hooks are on, but git config turns off ${still.join(", ")}. Use /toggle-hook --repo or --global.`
            : "All hooks are on.",
        }
      : {
          value: value([...others, ...HOOKS]),
          text: `All hooks are off until you quit the agent.${commit}`,
        };
  }
  const wrong = unknown(name, NAMES);
  if (wrong) return same(wrong);
  const scope = moved(name, config);
  if (scope)
    return same(`${name} is off ${where(scope)}. Use /toggle-hook ${flag(scope)} ${name}.`);
  return off.includes(name)
    ? {
        value: value(off.filter((hook) => hook !== name)),
        text: `${name} is on.`,
      }
    : {
        value: value([...off, name]),
        text: `${name} is off until you quit the agent.${name.startsWith("format-code") ? commit : ""}`,
      };
}

/** One change to git config: the name, and whether to turn it on or off. */
export interface Write {
  name: string;
  on: boolean;
}

/**
 * Runs `/toggle-hook --repo <name>` or `--global <name>`: flips one name of
 * NAMES in one scope of git config, or with `all` flips every hook. `config`
 * is the state that the flip starts from: for `--global`, the global config
 * only, so that a repository key does not decide the global flip. Returns
 * the writes and the text for the user. No name lists the state, as with no
 * flag.
 */
export function toggleConfig(
  current: string | undefined,
  args: string,
  config: Config,
  scope: Scope,
): { writes: Write[]; text: string } {
  const name = nameIn(args);
  const same = (text: string) => ({ writes: [], text });
  if (!name) return same(list(current, config));
  if (name === "all") {
    const off = HOOKS.filter((hook) => !gitOn(hook, config));
    return off.length
      ? {
          writes: off.map((name) => ({ name, on: true })),
          text: `All hooks are on ${where(scope)}.`,
        }
      : {
          writes: HOOKS.map((name) => ({ name, on: false })),
          text: `All hooks are off ${where(scope)}.`,
        };
  }
  const wrong = unknown(name, NAMES);
  if (wrong) return same(wrong);
  const on = !gitOn(name, config);
  return {
    writes: [{ name, on }],
    text: `${name} is ${on ? "on" : "off"} ${where(scope)}.`,
  };
}

/**
 * The file that `--global` writes: GIT_CONFIG_GLOBAL, else ~/.gitconfig.
 * Plain `git config --global` writes to ~/.config/git/config when
 * ~/.gitconfig does not exist, and chezmoi manages that file. Git reads
 * ~/.gitconfig after it, so a value there wins.
 */
export function globalFile(env: { GIT_CONFIG_GLOBAL?: string; HOME?: string }): string | undefined {
  return env.GIT_CONFIG_GLOBAL || (env.HOME && `${env.HOME}/.gitconfig`);
}

/**
 * Runs `/toggle-hook <args>`: reads the git config with `git`, and writes it
 * for `--repo`, and for `--global` to `global` (see globalFile). Returns the
 * new AGENT_HOOKS_DISABLE value, the text, and the git config after the
 * run, for the status line.
 */
export async function command(
  current: string | undefined,
  args: string,
  git: Git,
  global?: string,
): Promise<{ value: string | undefined; text: string; config: Config }> {
  const read = await readScopes(git);
  const before = read.config;
  const [option, ...rest] = args.trim().split(/\s+/);
  const scope: Scope | undefined =
    option === "--repo" ? "repo" : option === "--global" ? "global" : undefined;
  if (!scope) return { ...toggle(current, args, before), config: before };
  const name = rest.join(" ");
  // No name lists the state that the hooks see.
  if (!name) return { ...toggle(current, "", before), config: before };
  // A global flip starts from the global values, also when the repository or
  // the environment hides them.
  const seen = (state: { config: Config; global: Config }) =>
    scope === "global" ? state.global : state.config;
  const { writes, text } = toggleConfig(current, name, seen(read), scope);
  const level = scope === "repo" ? ["--local"] : global ? ["--file", global] : ["--global"];
  const failed = async (name: string) => ({
    value: current,
    text: `Not changed: git config failed for ${name}.${scope === "repo" ? " --repo needs a git repository." : ""}`,
    // With `all`, the writes before this one stay.
    config: await readConfig(git),
  });
  for (const { name, on } of writes) {
    // A name back on loses its key, so that the git config stays clean.
    // The -all forms also change a key that the file sets more than once.
    const argv = on ? ["--unset-all", key(name)] : ["--replace-all", key(name), "false"];
    const ran = await git(["config", ...level, ...argv]);
    // --local fails outside a git repository. --unset-all exits 5 when the scope
    // does not set the key.
    if (ran?.exitCode !== 0 && !(argv[0] === "--unset-all" && ran?.exitCode === 5))
      return failed(name);
  }
  // A key in another file, such as ~/.config/git/config or a file that the
  // repository includes, can still keep a name from the state it should have.
  // A value written in the scope wins over it.
  const missed = (config: Config) => writes.filter(({ name, on }) => gitOn(name, config) !== on);
  let after = await readScopes(git);
  const outside = missed(seen(after));
  if (outside.length) {
    for (const { name, on } of outside) {
      const ran = await git(["config", ...level, "--replace-all", key(name), String(on)]);
      if (ran?.exitCode !== 0) return failed(name);
    }
    after = await readScopes(git);
    // An include after the written key, a worktree key, or the environment.
    const still = missed(seen(after)).map(({ name }) => name);
    if (still.length)
      return {
        value: current,
        text: `Not changed: another git config value still decides ${still.join(", ")}.`,
        config: after.config,
      };
  }
  // A global write cannot win over the repository.
  const kept = missed(after.config).map(({ name }) => name);
  return {
    value: current,
    text: kept.length
      ? `${text} This repository overrides ${kept.join(", ")}: use /toggle-hook --repo.`
      : text,
    config: after.config,
  };
}

/** The status line text while a hook is off. */
export function status(value: string | undefined, config: Config = new Map()): string | undefined {
  const session = names(value);
  const off = NAMES.flatMap((name) => {
    const scope = moved(name, config);
    if (scope) return [`${name} (${scope})`];
    return session.includes(name) ? [name] : [];
  });
  return off.length ? `hooks off: ${off.join(", ")}` : undefined;
}
