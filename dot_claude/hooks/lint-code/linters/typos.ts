/**
 * typos, the spelling check. It reads every selected file in one run, also a file that no linter
 * takes. The model decides for each finding whether to fix the word or to accept it, because
 * typos does not know the context: on 2026-12-21 it gave 8 findings in the 635 files of this
 * repository, and all 8 were correct text, such as a partial word in a test.
 * docs/linters/typos.md tells where an accepted word goes.
 */
import type { Io, Settings } from "../core.ts";

/** The program, which is also the repo key agent-hook.lint-code.typos. */
export const TYPOS = "typos";

/** What the model does with the findings. `shared` is the word list for all repositories. */
const request = (
  shared: string,
) => `Decide for each spelling finding from its context. A finding is often correct text, such as a name, a quote, or test input:
- A clear mistake: fix the word in the file. Do not run \`typos --write-changes\`, because it does not read the context.
- A word that is correct in any repository, such as a package name: add \`word = "word"\` in lower case, with a comment that says what it is, to the source file that the header of ${shared} names, then run the command in that header. If that source file does not exist, use the .typos.toml of the repository.
- A word that is correct only in this repository: add it under [default.extend-words] in the typos config in the repository root, or in a new .typos.toml.
- A short fragment, or a word that is correct only in one place: add a narrow pattern to extend-ignore-re under [default] in that config, not a word.
- Not clear: change nothing and ask the user.
Give the user one line for each finding, with the decision and the reason.
`;

/** The spelling findings, with the request unless the check only reports; undefined if none. */
export async function spelling(
  files: string[],
  io: Io,
  settings: Settings,
): Promise<string | undefined> {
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
  // A run from the source tree has only the template, which is also valid TOML.
  const deployed = `${settings.configDir}/spelling.toml`;
  const shared = (await io.stat(deployed)) ? deployed : `${deployed}.tmpl`;
  // --force-exclude: extend-exclude of the config also counts for a path that is given by name.
  const argv = [TYPOS, "--format", "brief", "--color", "never", "--force-exclude", "-c", shared];
  // The brief format does not tell which file has the misspelled name, so only the full check
  // reads the names.
  if (!settings.all) argv.push("--no-check-filenames");
  const ran = await io.run([...argv, "--file-list", "-"], { stdin: paths.join("\n") });
  if (ran?.exitCode === 0) return;
  // Exit code 2 is a finding. Each other code is a failure of typos, such as a broken config.
  if (ran?.exitCode !== 2) {
    settings.notice?.(
      `Lint coverage incomplete: ${TYPOS}: ${!ran ? "could not start (missing executable or invalid working directory)" : ran.output.trim()}`,
    );
    return;
  }
  const lines = ran.output.trimEnd().split("\n");
  const found = settings.all ? lines : await onChangedLines(lines, io);
  if (!found.length) return;
  return `Spelling findings from typos:\n${found.join("\n")}\n${settings.verify || settings.all ? "" : request(shared)}`;
}

/** The findings on lines that differ from HEAD, so that old text gives no request. */
async function onChangedLines(findings: string[], io: Io): Promise<string[]> {
  const changed = new Map<string, [start: number, end: number][] | undefined>();
  const kept: string[] = [];
  for (const finding of findings) {
    const [, file, line] = /^(.*):(\d+):\d+: error: /.exec(finding) ?? [];
    if (file !== undefined && !changed.has(file)) changed.set(file, await hunks(file, io));
    const ranges = file === undefined ? undefined : changed.get(file);
    if (!ranges || ranges.some(([start, end]) => Number(line) >= start && Number(line) < end))
      kept.push(finding);
  }
  return kept;
}

/** The changed line ranges of a file; undefined for a file that is not in HEAD, which is all new. */
async function hunks(file: string, io: Io): Promise<[start: number, end: number][] | undefined> {
  const options = ["--unified=0", "--no-color", "--no-ext-diff", "--no-textconv", "--no-renames"];
  const diff = await io.run(["git", "--literal-pathspecs", "diff", ...options, "HEAD", "--", file]);
  if (diff?.exitCode !== 0 || !diff.output) return;
  return [...diff.output.matchAll(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm)].map(([, start, count]) => [
    Number(start),
    Number(start) + Number(count ?? 1),
  ]);
}
