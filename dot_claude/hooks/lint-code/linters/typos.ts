/**
 * typos, the spelling report. It reads every selected file in one run, also a file that no linter
 * takes. A finding is a notice and never a lint error, so no adapter asks the model for a
 * correction: on 2026-12-21 typos gave 8 findings in the 635 files of this repository, and all 8
 * were correct text, such as a partial word in a test. docs/linters/typos.md tells how a
 * repository accepts a word.
 */
import type { Io, Settings } from "../core.ts";

/** The program, which is also the repo key agent-hook.lint-code.typos. */
export const TYPOS = "typos";

export async function spelling(files: string[], io: Io, settings: Settings): Promise<void> {
  const off = (settings.disable ?? "").split(/[ ,]+/);
  if (off.includes("all") || off.includes("spell") || settings.toolsOff?.has(TYPOS)) return;
  const root = settings.root;
  // Paths from the root keep the report short. typos finds the config of the repository from the
  // folder it runs in, which is the root.
  // shortcut: --file-list takes one path on each line, and typos stops on a path that does not
  // exist, so a file with a newline in its name is not read. Pass the paths as arguments, in
  // groups below the argument limit of the system, if such a file must be read.
  const paths = files
    .filter((file) => !file.includes("\n"))
    .map((file) => (root && file.startsWith(`${root}/`) ? file.slice(root.length + 1) : file));
  if (!paths.length) return;
  // --force-exclude: extend-exclude of the config also counts for a path that is given by name.
  const ran = await io.run(
    [TYPOS, "--format", "brief", "--color", "never", "--force-exclude", "--file-list", "-"],
    { stdin: paths.join("\n") },
  );
  if (ran?.exitCode === 0) return;
  // Exit code 2 is a finding. Each other code is a failure of typos, such as a broken config.
  settings.notice?.(
    ran?.exitCode === 2
      ? `Spelling report from typos. This is a report, not a request for a correction:\n${ran.output.trimEnd()}`
      : `Lint coverage incomplete: ${TYPOS}: ${!ran ? "could not start (missing executable or invalid working directory)" : ran.output.trim()}`,
  );
}
