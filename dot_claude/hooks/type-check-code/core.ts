/**
 * The type-check-code logic: when the agent stops, runs each checker of CHECKERS once on each
 * project that it finds for the changed files that git reports. tsc, pyrefly, and go vet run in
 * parallel, one module each in checkers/. The adapters pass in the file and process functions, and
 * each adapter keeps its own loop guard.
 *
 * Adapters: pi.ts (pi), omp.ts (omp), command.ts (Claude Code and Codex).
 * Why a stop and not each edit: docs/internals/implementation.md.
 */

import { goVet } from "./checkers/go-vet.ts";
import { pyrefly } from "./checkers/pyrefly.ts";
import { tsc } from "./checkers/tsc.ts";

export interface Io {
  /** Whether a path is a regular file. */
  isFile(path: string): Promise<boolean>;
  /** Whether a path is a regular file that this user may execute. */
  isProgram(path: string): Promise<boolean>;
  /**
   * The exit code, stdout, and stderr; undefined when the program cannot start. `timedOut` when
   * the time limit stopped it, with an exit code other than 0.
   */
  run(
    argv: string[],
    cwd: string,
  ): Promise<{ exitCode: number; stdout: string; stderr: string; timedOut?: true } | undefined>;
}

export interface Settings {
  /**
   * AGENT_HOOKS_DISABLE: the hooks /toggle-hook turned off, and the checkers as
   * type-check-code.<key>.
   */
  hooksOff?: string;
}

/** One command of a checker, which runs at the repository root. */
export interface Run {
  argv: string[];
  /** The config file of a project below the root, for the notice. */
  project?: string;
}

/** A type checker: the files that start it, and its commands. */
export interface Checker {
  /**
   * The key that turns it off: agent-hook.type-check-code.<key> in git config, or
   * type-check-code.<key> in AGENT_HOOKS_DISABLE.
   */
  key: string;
  /** The file extensions without the dot. A changed file with one of them starts the checker. */
  extensions: string[];
  /** The commands for the changed `files`, relative to `root`; none skips the checker. */
  runs(root: string, files: string[], io: Io): Promise<Run[]>;
  /** Output of a failed run that is not a type error, so it does not block. */
  noErrors?: RegExp;
  /** The line after the errors, which tells the model what to do. */
  advice: string;
}

export const CHECKERS: Checker[] = [tsc, pyrefly, goVet];

/** How many projects of one checker run at once, because each run loads a whole project. */
const MAX_RUNS = 4;

/** The name of this hook in AGENT_HOOKS_DISABLE and in git config. */
const HOOK = "type-check-code";

/** What a check found: the type errors for the model, and the checkers that gave no result. */
export interface Report {
  errors?: string;
  /** Coverage notices. They ask for no correction: the model cannot make a checker faster. */
  notices: string[];
}

/** Type-checks the repository that holds `cwd`. */
export async function check(cwd: string, io: Io, settings: Settings): Promise<Report> {
  const notices: string[] = [];
  const sessionOff = new Set((settings.hooksOff ?? "").split(/[\s,]+/));
  if (sessionOff.has(HOOK)) return { notices };
  // Outside a work tree there is nothing to compare, so skip. Run from the root, so each checker
  // sees the same scope as the changed-path list.
  const top = await io.run(["git", "rev-parse", "--show-toplevel"], cwd);
  if (top?.exitCode !== 0) return { notices };
  const root = top.stdout.replace(/\n$/, "");
  // /toggle-hook --repo turns the hook or one checker off in the git config of the repository. A
  // value that is not a boolean keeps it on.
  const repoOff = async (key: string) =>
    (
      await io.run(["git", "config", "--type=bool", "--get", `agent-hook.${HOOK}.${key}`], root)
    )?.stdout.trim() === "false";
  if (await repoOff("enabled")) return { notices };
  // Tracked edits against HEAD plus untracked files, without deleted files.
  // A diff with no HEAD (the first commit) fails and adds nothing.
  // shortcut: a git diff also covers work from before the session. The
  // upgrade is the edited paths from the transcript.
  const git = async (...args: string[]) => {
    const ran = await io.run(["git", ...args], root);
    return ran?.exitCode === 0 ? ran.stdout.split("\0") : [];
  };
  const changed = [
    ...(await git("diff", "--name-only", "-z", "--diff-filter=d", "HEAD")),
    ...(await git("ls-files", "-z", "--others", "--exclude-standard")),
  ];

  // In parallel, so the hook takes as long as the slowest checker, not their sum. A missing
  // checker is a skip.
  const found = await Promise.all(
    CHECKERS.map(async (checker) => {
      if (sessionOff.has(`${HOOK}.${checker.key}`)) return "";
      const files = changed.filter((path) =>
        checker.extensions.includes(/\.([^./]+)$/.exec(path)?.[1] ?? ""),
      );
      if (!files.length) return "";
      if (await repoOff(checker.key)) return "";
      const runs = await checker.runs(root, files, io);
      const outputs = runs.map(() => "");
      const queue = [...runs.entries()];
      const work = async () => {
        for (let next = queue.shift(); next; next = queue.shift()) {
          const [index, { argv, project }] = next;
          const ran = await io.run(argv, root);
          if (ran?.timedOut) {
            const name = checker.key + (project ? ` on ${project}` : "");
            notices.push(
              `Type check coverage incomplete: ${name} did not finish within its time limit, so it checked nothing.`,
            );
          } else if (ran && ran.exitCode !== 0) {
            const output = (ran.stdout + ran.stderr).replace(/\n+$/, "");
            if (!checker.noErrors?.test(output)) outputs[index] = `${output}\n`;
          }
        }
      };
      await Promise.all(Array.from({ length: MAX_RUNS }, work));
      const output = outputs.join("");
      return output && `${output}${checker.advice}\n`;
    }),
  );
  return { errors: found.join("") || undefined, notices };
}
