/**
 * The lint-prose logic: lints the prose in the file a Write or Edit changed,
 * through check.sh and Vale. Only the alerts in paragraphs that git reports as
 * changed count, and each alert blocks once per session. A shell call names
 * no file it writes, so `shellFiles` takes its files from the log of
 * track-session-changes. The adapters pass in the file and process functions,
 * because a mod reaches them only through `$`.
 *
 * Adapters: hooks/register.ts (Claude Code mod), pi.ts and omp.ts (pi and
 * omp), command.ts (Codex). Design notes and the rules: docs/internals/implementation.md.
 */

export interface Io {
  /** Whether a path is a regular file. */
  isFile(path: string): Promise<boolean>;
  /** The path with every link resolved; undefined when it is missing. */
  realpath(path: string): Promise<string | undefined>;
  /** The text of a file; undefined if it cannot be read. */
  read(path: string): Promise<string | undefined>;
  /** Writes the whole text of a file. */
  write(path: string, text: string): Promise<void>;
  /** The exit code, stdout, and stderr; undefined when the program cannot start. */
  run(
    argv: string[],
    cwd: string,
  ): Promise<{ exitCode: number; stdout: string; stderr: string } | undefined>;
}

export interface Settings {
  /** CLAUDE_LINT_DISABLE: "prose" or "all" turns the hook off. */
  disable?: string;
  /** TMPDIR: files under it are throwaway, and the session record goes in it. */
  tmpdir?: string;
  /** The Vale config and scripts/check.sh: ~/.config/vale, or LINT_PROSE_VALE_DIR. */
  valeDir: string;
  /** AGENT_HOOKS_DISABLE: the hooks /toggle-hook turned off. */
  hooksOff?: string;
}

/** What to say: `block` goes to the model, `notice` to the user only. */
export interface Result {
  block?: string;
  notice?: string;
}

/**
 * The line before the alerts of a block. It names what `changedLines` compares, because the
 * alerts can be in a paragraph that an earlier call or another session changed.
 */
export const HEADER =
  "Prose lint errors in the paragraphs that differ from git HEAD, or in the whole file when it has no committed version. An earlier call or another session can have made the change. Fix them:";

const PROSE = /\.(md|markdown|org|html?|txt)$/;
const BLANK = /^\s*$/;
// Where a block or a section of an HTML page starts or ends. Each is a lookahead, so a split
// keeps the length of the page.
const BLOCK =
  /(?=<\/?(?:p|[uod]l|li|d[dt]|blockquote|div|section|article|aside|main|header|footer|nav|h[1-6]|table|caption|t[rdh]|figure|figcaption|pre|title|body)\b)/i;
const SECTION = /(?=<h[1-6]\b|<\/section\b)/i;
const SESSION = /^[A-Za-z0-9_-]+$/;

const dirname = (path: string) => path.slice(0, path.lastIndexOf("/")) || "/";

/**
 * A file under /tmp, /var/tmp, or TMPDIR is scratch prose, not project prose.
 * macOS resolves /tmp to /private/tmp, so both sides drop that prefix.
 */
function throwaway(file: string, tmpdir: string | undefined): boolean {
  const plain = (path: string) => path.replace(/^\/private/, "");
  // The slash keeps a sibling such as $TMPDIR-project out.
  const dirs = ["/tmp/", "/var/tmp/", ...(tmpdir ? [`${plain(tmpdir).replace(/\/$/, "")}/`] : [])];
  return dirs.some((dir) => plain(file).startsWith(dir));
}

/**
 * The line numbers of a file that differ from HEAD. Undefined when there is no
 * base to compare to: outside git, an untracked file, or a first commit. Then
 * every line is new. docs/internals/implementation.md "Only the changed paragraphs".
 */
async function changedLines(file: string, io: Io): Promise<Set<number> | undefined> {
  const dir = dirname(file);
  const git = (...args: string[]) => io.run(["git", "--literal-pathspecs", ...args], dir);
  if ((await git("ls-files", "--error-unmatch", "--", file))?.exitCode !== 0) return undefined;
  // Before the first commit there is no HEAD, and the diff fails.
  // The flags undo a git config that changes the form of the output.
  const plain = [
    "--no-ext-diff",
    "--no-textconv",
    "--text",
    "--no-color",
    "--inter-hunk-context=0",
  ];
  const diff = await git("diff", ...plain, "-U0", "HEAD", "--", file);
  if (diff?.exitCode !== 0) return undefined;
  const lines = new Set<number>();
  // A hunk header is @@ -a,b +start,count @@. A count of 0 is a deletion
  // after line start, and that line still marks its paragraph as changed.
  for (const [, start, count = "1"] of diff.stdout.matchAll(/^@@ \S+ \+(\d+)(?:,(\d+))?/gm)) {
    for (let i = 0; i < Math.max(Number(count), 1); i++) lines.add(Number(start) + i);
  }
  return lines;
}

/**
 * The paragraph that starts at a 1-based line: its lines up to the next blank
 * line.
 */
function paragraph(lines: string[], start: number): string[] {
  const end = lines.findIndex((line, i) => i >= start && BLANK.test(line));
  return lines.slice(start - 1, end < 0 ? undefined : end);
}

/**
 * The text that the once-per-session record keeps for an alert: its paragraph.
 * An HTML page often has no blank line, or is one line, so there it is the text
 * of the block or section that the alert is about, without tags. White space
 * does not count, because a formatter wraps the lines and the tags again.
 */
function recordText(file: string, lines: string[], alert: string): string {
  const [line = "", column = "", rule = ""] = alert.split(":");
  const text = paragraph(lines, Number(line)).join("\n");
  if (!/\.html?$/.test(file)) return text;
  const page = lines.join("\n");
  const start = lines.slice(0, Number(line) - 1).reduce((sum, { length }) => sum + length + 1, 0);
  const end = start + (lines[Number(line) - 1] ?? "").length;
  const at = start + Number(column) - 1;
  // A word rule reports column 1 of the line where the text starts, and its count. Another
  // rule reports the column of a match in the text.
  const count = / of ([\d.]+) words/.exec(alert)?.[1];
  let found: string | undefined;
  let nearest = Infinity;
  let from = 0;
  for (const block of page.split(rule === "Writing.SectionWords" ? SECTION : BLOCK)) {
    const first = from + (/^(?:\s|<[^>]*>)*/.exec(block)?.[0].length ?? 0);
    const words = block.replace(/<[^>]*>/g, " ").trim();
    let off = Infinity;
    if (!count && at >= from && at < from + block.length) off = 0;
    if (count && first >= start && first <= end)
      off = Math.abs(words.split(/\s+/).length - Number(count));
    if (off < nearest) [nearest, found] = [off, words];
    from += block.length;
  }
  return (found ?? text).replace(/\s+/g, "");
}

/**
 * Whether the git config of the repository that holds `dir` sets
 * agent-hook.lint-prose.enabled to false, as /toggle-hook --repo does.
 * Outside git, a missing key, or a value that is not a boolean: false.
 */
async function repoOff(dir: string, io: Io): Promise<boolean> {
  const key = "agent-hook.lint-prose.enabled";
  const ran = await io.run(["git", "config", "--type=bool", "--get", key], dir);
  return ran?.stdout.trim() === "false";
}

/** The session of a track-session-changes log: its home folder, agent, and id. */
export interface Log {
  home: string;
  agent: string;
  session: string;
}

/**
 * The prose files that a shell call wrote, from the log of
 * track-session-changes: the lines of `tool` with status A or M that ended at
 * or after `since`, in ms. The adapter makes sure that track-session-changes
 * wrote them before this runs. A file counts only when `text`, the command,
 * names its basename, because the snapshot also logs a file that another
 * process changed during the call. docs/internals/implementation.md "Shell calls".
 */
export async function shellFiles(
  io: Io,
  log: Log,
  tool: string,
  since: number,
  text: string,
): Promise<string[]> {
  if (!log.home || !SESSION.test(log.session) || !SESSION.test(log.agent)) return [];
  // The same path as `logFile` in ../track-session-changes/core.ts.
  const file = `${log.home}/.local/state/agent-changes/${log.agent}/${log.session}.tsv`;
  // shortcut: the last 1000 lines, so a call that logs more files can miss
  // its first ones. The upgrade is a read from the log size at the call start.
  const ran = await io.run(["tail", "-n", "1000", file], "/");
  if (ran?.exitCode !== 0) return [];
  const files = new Set<string>();
  for (const line of ran.stdout.split("\n")) {
    const [, end = "", name, status = "", , path = ""] = line.split("\t");
    if (name !== tool || !/^[AM]$/.test(status) || !(Date.parse(end) >= since)) continue;
    if (PROSE.test(path) && text.includes(path.slice(path.lastIndexOf("/") + 1))) files.add(path);
  }
  return [...files];
}

/** Lints one file. The session id keys the once-per-session record. */
export async function check(
  file: string | undefined,
  session: string | undefined,
  io: Io,
  settings: Settings,
): Promise<Result> {
  const names = (list = "") => list.split(/[\s,]+/);
  if (
    names(settings.hooksOff).includes("lint-prose") ||
    names(settings.disable).some((name) => name === "all" || name === "prose")
  )
    return {};
  if (!file || !PROSE.test(file) || !(await io.isFile(file))) return {};
  // The call changed the target of a link, so a skip of the target counts too.
  const target = (await io.realpath(file)) ?? file;
  for (const path of new Set([file, target]))
    if (throwaway(path, settings.tmpdir) || (await repoOff(dirname(path), io))) return {};
  const dir = dirname(file);
  // Run it, not a PATH lookup: a mise shim with no version set for this
  // directory is on PATH but fails, and its error would block as an alert.
  if ((await io.run(["vale", "--version"], dir))?.exitCode !== 0) return {};
  // Vale on PATH but no config: chezmoi did not deploy ~/.config/vale here.
  const script = `${settings.valeDir}/scripts/check.sh`;
  if (!(await io.isFile(script)))
    return {
      notice: `lint-prose: ${script} is missing, so the prose was not checked. Run \`just chezmoi\` to deploy the Vale config.\n`,
    };

  // check.sh exits 1 on alerts and 2 when Vale fails, such as on a broken
  // rule. A failure is not the prose's fault, so it goes to the user and does
  // not block. docs/internals/implementation.md "Why it blocks".
  const ran = await io.run(["bash", script, file], dir);
  if (!ran || ran.exitCode === 0) return {};
  const output = (ran.stdout + ran.stderr).replace(/\n+$/, "");
  if (ran.exitCode !== 1)
    return {
      notice: `lint-prose: Vale failed, so the prose was not checked:\n${output}\n`,
    };

  const lines = ((await io.read(file)) ?? "").replace(/\n$/, "").split("\n");
  const prefix = `${file}:`;
  let alerts = output.split("\n").filter(Boolean);
  // An alert names the first line of its paragraph, and the paragraph runs to
  // the next blank line, so a changed line anywhere in that span keeps it.
  // shortcut: a tight list is one span, so a change to one item keeps the
  // alerts of every long item in that list. The upgrade is item boundaries.
  // git diffs a tracked symlink as the path it holds, so ask it about the target.
  const changed = await changedLines(target, io);
  if (changed)
    alerts = alerts.filter((alert) => {
      if (!alert.startsWith(prefix)) return false;
      const start = Number(alert.slice(prefix.length).split(":")[0]);
      return paragraph(lines, start).some((_, i) => changed.has(start + i));
    });

  // An alert is a repeat when the record holds its file, rule, and paragraph
  // text. The text, not the line: an edit above the paragraph moves it, and an
  // edit that leaves it too long makes it new again. No valid session id, no
  // record: every alert blocks. docs/internals/implementation.md "Once per session".
  const record =
    session && SESSION.test(session)
      ? `${settings.tmpdir || "/tmp"}/lint-prose-${session}`
      : undefined;
  const before = record ? ((await io.read(record)) ?? "") : "";
  const seen = new Set(before.split("\n"));
  const added: string[] = [];
  const report: string[] = [];
  const repeats: string[] = [];
  for (const alert of alerts) {
    const place = alert.slice(alert.startsWith(prefix) ? prefix.length : 0);
    const rule = place.split(":")[2] ?? "";
    const key = JSON.stringify([file, rule, recordText(file, lines, place)]);
    if (seen.has(key)) repeats.push(alert);
    else {
      report.push(alert);
      seen.add(key);
      added.push(key);
    }
  }
  // shortcut: read and write back, because the mod's $.fs has no append. Two
  // calls at once in one session can drop a key, and that alert blocks once
  // more. The upgrade is an append in Io.
  // A record that cannot be written, such as in a TMPDIR that is gone, must not lose the alerts.
  if (record && added.length)
    await io.write(record, `${before}${added.join("\n")}\n`).catch(() => undefined);
  if (report.length) return { block: `${report.join("\n")}\n` };
  if (repeats.length)
    return {
      notice: `lint-prose: blocked on before in this session, so not again:\n${repeats.join("\n")}\n`,
    };
  return {};
}
