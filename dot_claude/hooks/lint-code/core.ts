/**
 * Lints changed and untracked source files once at the stop boundary. Each linter is a module in
 * linters/; this file selects the files, runs the linters, and collects the output.
 * linters/doc-refs.ts then looks for dead document paths in the whole repository, and the spelling
 * check of linters/typos.ts reads the selected files, with or without a linter.
 */

import { DOC_REFS, docRefs } from "./linters/doc-refs.ts";
import { markdown } from "./linters/markdown.ts";
import { orgTables } from "./linters/org-tables.ts";
import { oxlint } from "./linters/oxlint.ts";
import { ruff } from "./linters/ruff.ts";
import { shellcheck } from "./linters/shellcheck.ts";
import { tflint } from "./linters/tflint.ts";
import { spelling, TYPOS } from "./linters/typos.ts";
import { yaml } from "./linters/yaml.ts";

export interface Io {
  /** Whether the path is a regular file; undefined if missing. */
  stat(path: string): Promise<{ isFile: boolean } | undefined>;
  read(path: string): Promise<string>;
  /**
   * The exit code and output; undefined when the program cannot start. Runs
   * in `cwd` when given, else in the session folder, with `env` added to the environment.
   */
  run(
    argv: string[],
    options?: { cwd?: string; stdin?: string; env?: Record<string, string> },
  ): Promise<{ exitCode: number; output: string } | undefined>;
}

export interface Settings {
  /** The folder of the bundled .yamllint, .ansible-lint, and .tflint.hcl. */
  configDir: string;
  /** CLAUDE_LINT_DISABLE: keys (py js sh yaml tf md org refs spell) or "all", space or comma. */
  disable?: string;
  /** TMPDIR: files under it are throwaway and not linted. */
  tmpdir?: string;
  /** AGENT_HOOKS_DISABLE: the hooks /toggle-hook turned off, and the tools as lint-code.<tool>. */
  hooksOff?: string;
  /** Explicit repository check, including clean tracked files; skips are failures. */
  all?: boolean;
  /** Final report only, with no request for another correction. */
  verify?: boolean;
  /** Repository boundary for configuration discovery. Set by check. */
  root?: string;
  /**
   * The tools that agent-hook.lint-code.<tool> false turns off in the repository, or
   * lint-code.<tool> in AGENT_HOOKS_DISABLE for the session. Set by check.
   */
  toolsOff?: Set<string>;
  /** Non-blocking coverage notices, deduplicated by lint. */
  notice?: (message: string) => void;
}

/** A linter: the files it takes and its command for one file. */
export interface Linter {
  /** The CLAUDE_LINT_DISABLE key. */
  key: string;
  /** File extensions without the dot. */
  extensions: string[];
  /**
   * The programs that the command runs, each also a repo key: agent-hook.lint-code.<tool>. lint
   * skips a command whose program the repository turns off. toggle-hook PARTS holds the keys of
   * TOOLS.
   */
  tools: string[];
  /** The first line of a script that the linter takes when the file name has no extension. */
  shebang?: RegExp;
  /**
   * The command and the folder to run it in, else the repository root; undefined skips. With
   * stdin the command reads that text and not the file, and rewrite puts the file name back in
   * the output.
   */
  command(
    file: string,
    io: Io,
    settings: Settings,
  ): Promise<
    | {
        argv: string[];
        cwd?: string;
        stdin?: string;
        env?: Record<string, string>;
        rewrite?: (output: string) => string;
      }
    | undefined
  >;
  /** Output that tells the linter could not check the file, not a lint finding. */
  unavailable?: RegExp;
}

export const LINTERS: Linter[] = [ruff, oxlint, shellcheck, yaml, tflint, markdown, orgTables];

/** Each check that has a repo key: the tools of the linters, doc-refs, and typos. */
export const TOOLS = [...LINTERS.flatMap((linter) => linter.tools), DOC_REFS, TYPOS];

/**
 * The linter by extension. A file without an extension, and a .tmpl template, goes by its
 * shebang: only a linter with a shebang takes a template, so no linter reads a YAML template.
 */
const linterOf = async (file: string, io: Io) => {
  const name = file.slice(file.lastIndexOf("/") + 1);
  const template = name.endsWith(".tmpl");
  const extension = /\.([^.]+)$/.exec(template ? name.slice(0, -5) : name)?.[1];
  const found = LINTERS.find(
    ({ extensions, shebang }) =>
      extension && extensions.includes(extension) && (!template || shebang),
  );
  if (found || (extension && !template)) return found;
  const first = shebangOf(await io.read(file).catch(() => ""));
  return LINTERS.find(({ shebang }) => shebang?.test(first));
};

/** The first line after the template actions at the start, so a shebang below {{ if }} counts. */
export const shebangOf = (text: string) =>
  text.replace(/^(?:\s*\{\{[\s\S]*?\}\})+\s*/, "").split("\n", 1)[0] ?? "";

/**
 * check for the agent adapters: the lint errors, and the coverage notices with an exception as
 * one more notice. Each adapter then decides what its agent shows and whether it continues.
 */
export async function report(
  cwd: string,
  io: Io,
  settings: Settings,
): Promise<{ errors?: string; notices: string[] }> {
  const notices: string[] = [];
  try {
    const errors = await check(cwd, io, { ...settings, notice: (m) => notices.push(m) });
    return { errors, notices };
  } catch (error) {
    notices.push(`Lint coverage incomplete: ${String(error)}`);
    return { notices };
  }
}

/** Checks the repository that holds cwd; returns all lint failures together. */
export async function check(cwd: string, io: Io, settings: Settings): Promise<string | undefined> {
  const sessionOff = new Set((settings.hooksOff ?? "").split(/[\s,]+/));
  if (!settings.all && sessionOff.has("lint-code")) return;
  const top = await io.run(["git", "rev-parse", "--show-toplevel"], { cwd });
  if (!top || top.exitCode < 0) {
    const message = `Lint coverage incomplete: git: ${top?.output || "could not start"}`;
    settings.notice?.(message);
    return settings.all ? `${message}\n` : undefined;
  }
  if (top.exitCode !== 0)
    return settings.all ? "Lint check failed: not in a Git repository.\n" : undefined;
  const root = top.output.replace(/\n$/, "");
  const run: Io["run"] = (argv, options) => io.run(argv, { ...options, cwd: options?.cwd ?? root });
  // A value that is not a boolean makes git exit 128 and keeps the hook or tool on.
  const repoKeyOff = async (key: string) =>
    (
      await run(["git", "config", "--type=bool", "--get", `agent-hook.lint-code.${key}`])
    )?.output.trim() === "false";
  // An explicit full check ignores the hook toggle and the session, but not the tool keys.
  if (!settings.all && (await repoKeyOff("enabled"))) return;
  const repoToolsOff = await Promise.all(TOOLS.map(repoKeyOff));
  const notices: string[] = [];
  const files = await select(root, { ...io, run }, settings);
  const checked: Settings = {
    ...settings,
    root,
    toolsOff: new Set(
      TOOLS.filter(
        (tool, i) => repoToolsOff[i] || (!settings.all && sessionOff.has(`lint-code.${tool}`)),
      ),
    ),
    notice: (message) => {
      notices.push(message);
      settings.notice?.(message);
    },
  };
  const linted = await lint(files, { ...io, run }, checked);
  const dead = throwaway(`${root}/`, settings)
    ? undefined
    : await docRefs(files, { ...io, run }, checked);
  const output = linted || dead ? `${linted ?? ""}${dead ?? ""}` : linted;
  const spelled = await spelling(files, { ...io, run }, checked);
  if (output === undefined && !spelled && (!settings.all || notices.length === 0)) return;
  const report = `${output ?? ""}${spelled ?? ""}${settings.all ? notices.join("\n") : ""}`;
  // The spelling findings have their own heading, so that the model does not read them as errors.
  const heading = settings.verify
    ? "Final lint verification:\n"
    : output === undefined && spelled
      ? ""
      : "Lint errors:\n";
  return `${heading}${report}\n${settings.verify || settings.all ? "" : `${output === undefined ? "" : "Fix the lint errors. "}Run \`node ~/.claude/hooks/lint-code/repository.ts --changed\` to check again, then stop. Report any remaining failures.\n`}`;
}

/** Whether the path is in a temp folder, which only the full check reads. */
function throwaway(path: string, settings: Settings): boolean {
  const tmpdir = settings.tmpdir?.replace(/^\/private/, "").replace(/\/$/, "");
  const plain = path.replace(/^\/private/, "");
  return (
    !settings.all &&
    (/^\/(var\/)?tmp\//.test(plain) || Boolean(tmpdir && plain.startsWith(`${tmpdir}/`)))
  );
}

/**
 * The files to check in the repository at root: changed and untracked files, or with
 * settings.all every tracked and untracked file. Only regular files, and outside the temp folders
 * unless settings.all. lint takes the files that have a linter, and the spelling check takes
 * all of them. `io.run` runs in root.
 */
async function select(root: string, io: Io, settings: Settings): Promise<string[]> {
  const git = async (...args: string[]) => {
    const ran = await io.run(["git", ...args]);
    if (ran?.exitCode === 0) return ran.output.split("\0").filter(Boolean);
    throw new Error(`Cannot select lint targets: git ${args[0]} failed`);
  };
  // Without a .gitignore, an install leaves thousands of untracked files here, and a check of each
  // one passes the hook timeout with no report.
  const others = ["--others", "--exclude-standard", "--exclude=node_modules/"];
  // shortcut: git includes edits from before this session. Track transcript
  // paths instead if checks must exclude pre-existing uncommitted work.
  const head = await io.run(["git", "rev-parse", "--verify", "HEAD"]);
  const changed = new Set(
    settings.all || head?.exitCode !== 0
      ? await git("ls-files", "-z", "--cached", ...others)
      : [
          ...(await git("diff", "--name-only", "-z", "--diff-filter=d", "HEAD")),
          ...(await git("ls-files", "-z", ...others)),
        ],
  );
  const files: string[] = [];
  for (const name of changed) {
    const file = `${root}/${name}`;
    if (throwaway(file, settings)) continue;
    if ((await io.stat(file))?.isFile) files.push(file);
  }
  return files;
}

/**
 * Output of a mise shim of any linter that has no version set. The prefix is "mise ERROR", or "0:"
 * with MISE_VERBOSE=1, and each can have color codes. A source line in a finding has no such prefix.
 */
const MISE_SHIM_VERSION_MISSING =
  /^\s*(?:\p{Cc}\[[\d;]*m)*(?:mise\S* \S*ERROR\S*|0:) (?:\p{Cc}\[[\d;]*m)*No version is set for shim/mu;

/**
 * Lints every target, so one Bash call reports every file it wrote. Returns
 * the output of all linters when one failed, else undefined. A missing
 * linter skips its file.
 */
export async function lint(
  files: string[],
  io: Io,
  settings: Settings,
): Promise<string | undefined> {
  const off = (settings.disable ?? "").split(/[ ,]+/);
  let failed = false;
  let output = "";
  const notices = new Set<string>();
  const notice = (message: string) => {
    if (!notices.has(message)) settings.notice?.(message);
    notices.add(message);
  };
  for (const file of files) {
    const linter = await linterOf(file, io);
    if (!linter || off.includes("all") || off.includes(linter.key)) continue;
    if (linter.tools.every((tool) => settings.toolsOff?.has(tool))) continue;
    let found: Awaited<ReturnType<Linter["command"]>>;
    try {
      found = await linter.command(file, io, settings);
    } catch (error) {
      // A file that cannot be read must not hide the findings of the other files.
      notice(`Lint coverage incomplete: ${String(error)}`);
      continue;
    }
    if (!found || settings.toolsOff?.has(found.argv[0] ?? "")) continue;
    const program = found.argv[0];
    const ran = await io.run(found.argv, { cwd: found.cwd, stdin: found.stdin, env: found.env });
    if (
      !ran ||
      ran.exitCode < 0 ||
      linter.unavailable?.test(ran.output) ||
      MISE_SHIM_VERSION_MISSING.test(ran.output)
    ) {
      notice(
        `Lint coverage incomplete: ${program}: ${!ran ? "could not start (missing executable or invalid working directory)" : ran.output.trim()}`,
      );
      continue;
    }
    output += found.rewrite?.(ran.output) ?? ran.output;
    if (ran.exitCode !== 0) failed = true;
  }
  return failed ? output : undefined;
}
