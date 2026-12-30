/**
 * The text of `/session-changes`, from the session log of ./core.ts: the repos
 * and folders that the session changed, the files with `--files`, and the diff
 * of a file or folder with `--diff`. The mod, pi.ts, and omp.ts call it. No Node
 * import, so the mod can run it.
 *
 * It compares the first text of each file in the log with the last one, so a
 * file that the session made and deleted, or changed back, is not in the list.
 */

import {
  bareRepo,
  cachedRepos,
  dirname,
  ensureDir,
  logFile,
  objectEnv,
  objectsDir,
  resolve,
  stateDir,
  type Io,
  type Where,
} from "./core.ts";

export const COMMAND = {
  name: "session-changes",
  description:
    "List the repositories and folders that this session changed, their files, or the diff of a path",
  argumentHint: "[--files | --diff <path>]",
};

/** A file of the log. A blob ID is "" when there was no file, undefined when it is not known. */
interface File {
  path: string;
  /** The repo top, or the folder of a file outside every repo. */
  top: string;
  before?: string;
  after?: string;
  /** A call changed the file but not its text, such as a chmod. */
  mode: boolean;
}

/** The size of a change, and its hunks for `--diff`. */
interface Diff {
  added: number;
  removed: number;
  binary: boolean;
  hunks: string;
}

const status = ({ before, after }: File) => (before === "" ? "A" : after === "" ? "D" : "M");

/** The changed files of a log, its places in the order of the first change, and its repos. */
function readLog(text: string) {
  const files = new Map<string, File>();
  const tops = new Set<string>();
  const repos = new Set<string>();
  const moved = new Set<string>();
  for (const line of text.split("\n")) {
    const [, , , kind, repo = "", path = "", , before, after] = line.split("\t");
    if (!repo && !path) continue;
    const top = repo || dirname(path);
    tops.add(top);
    if (repo) repos.add(repo);
    if (kind === "C") {
      moved.add(top);
      continue;
    }
    const file = files.get(path) ?? {
      path,
      top,
      before: kind === "A" ? "" : before || undefined,
      mode: false,
    };
    // A folder can become a repo during the session, so the last top counts.
    file.top = top;
    file.after = kind === "D" ? "" : after || undefined;
    file.mode ||= !!before && before === after;
    files.set(path, file);
  }
  const net = [...files.values()].filter(
    ({ before, after, mode }) =>
      before === undefined || after === undefined || before !== after || (mode && before !== ""),
  );
  net.sort((a, b) => (a.path < b.path ? -1 : 1));
  return { files: net, tops: [...tops], repos, moved };
}

/**
 * The diffs between the first and the last blob of each file, in four git starts for all files.
 * The blobs go in two flat trees, where the name of a file is its number in `files`: a real path
 * can hold `.git`, which git refuses in a tree. A file with a blob that is not known or that git
 * no longer has gets no diff. `cut` when the adapter kept only the first part of the output.
 */
async function diffFiles(io: Io, where: Where, repos: Set<string>, files: File[], hunks: boolean) {
  const diffs = new Map<File, Diff>();
  const none = { diffs, cut: false };
  const ids = [...new Set(files.flatMap(({ before, after }) => [before, after]))].filter((id) =>
    /^[0-9a-f]{40}$/.test(id ?? ""),
  );
  if (!ids.length) return none;
  const objects = objectsDir(where);
  await ensureDir(io, objects);
  const found = await cachedRepos(io, stateDir(where), [...repos]);
  const env = objectEnv(objects, ...[...found.values()].filter((repo) => repo !== undefined));
  const dir = `--git-dir=${await bareRepo(io, where)}`;
  const git = (args: string[], stdin = "") => io.run(["git", dir, ...args], { env, stdin });

  const held = await git(["cat-file", "--batch-check"], ids.map((id) => `${id}\n`).join(""));
  const known = new Set(["", ...(held?.stdout.match(/^[0-9a-f]{40}(?= blob )/gm) ?? [])]);
  const whole = (file: File) => known.has(file.before ?? "?") && known.has(file.after ?? "?");
  const tree = async (side: "before" | "after") => {
    const rows = files.map((file, i) =>
      file[side] && whole(file) ? `100644 blob ${file[side]}\t${i}\n` : "",
    );
    return (await git(["mktree"], rows.join("")))?.stdout.trim();
  };
  const [before, after] = await Promise.all([tree("before"), tree("after")]);
  if (!before || !after) return none;
  const options = ["--no-renames", "--no-ext-diff", "--no-textconv", "--numstat"];
  if (hunks) options.push("-p");
  const ran = await git(["diff-tree", ...options, before, after]);
  if (ran?.exitCode !== 0) return none;
  const [counts = "", ...patches] = ran.stdout.split("\ndiff --git ");
  for (const row of counts.split("\n")) {
    const [added, removed, name] = row.split("\t");
    const file = name ? files[Number(name)] : undefined;
    if (!file) continue;
    const binary = added === "-";
    diffs.set(file, {
      added: binary ? 0 : Number(added),
      removed: binary ? 0 : Number(removed),
      binary,
      hunks: "",
    });
  }
  for (const patch of patches) {
    const file = files[Number(/^a\/(\d+) /.exec(patch)?.[1] ?? -1)];
    const diff = file && diffs.get(file);
    const start = patch.indexOf("\n@@ ");
    if (diff && start !== -1) diff.hunks = patch.slice(start + 1).trimEnd();
  }
  return { diffs, cut: ran.truncated };
}

/** The paths of a repo that differ from its last commit; undefined when git fails. */
async function uncommitted(io: Io, top: string): Promise<string[] | undefined> {
  const args = ["status", "--porcelain", "-z", "--no-renames", "--untracked-files=all"];
  const ran = await io.run(["git", "--no-optional-locks", "-C", top, ...args]);
  if (ran?.exitCode !== 0) return undefined;
  return ran.stdout
    .split("\0")
    .filter(Boolean)
    .map((entry) => `${top}/${entry.slice(3)}`);
}

const size = ({ added, removed }: { added: number; removed: number }) =>
  [added && `+${added}`, removed && `-${removed}`].filter(Boolean).join(" ");
const sizeOf = (diff: Diff | undefined) => (diff?.binary ? "binary" : diff ? size(diff) : "");
/** A repo here is one that an agent made for a check, on Linux or macOS. */
const TEMPORARY = /^(\/private)?\/(tmp|var\/tmp|var\/folders)\//;
/** The cells that hold text, with two spaces between them. */
const row = (...cells: string[]) => cells.filter(Boolean).join("  ").trimEnd();

/** The text of `/session-changes <args>`. A relative path counts from `cwd`, then from each place. */
export async function report(io: Io, where: Where, cwd: string, args = ""): Promise<string> {
  const [, flag = "", rest = ""] = /^(\S*)\s*(.*)$/s.exec(args.trim()) ?? [];
  if (flag === "--diff" ? !rest : rest || (flag && flag !== "--files"))
    return `Usage: /${COMMAND.name} ${COMMAND.argumentHint}`;
  const text = await io.read(logFile(where));
  if (text === undefined && (await io.exists(logFile(where))))
    return `Cannot read the session log: ${logFile(where)}`;
  const log = readLog(text ?? "");
  let { files } = log;
  if (flag === "--diff") {
    const at = (path: string) =>
      files.filter((file) => file.path === path || file.path.startsWith(`${path}/`));
    const path = rest.replace(/^~(?=\/|$)/, where.home);
    const near = at(resolve(cwd, path));
    files = near.length ? near : [...new Set(log.tops.flatMap((top) => at(resolve(top, path))))];
    if (!files.length) return `No changes in this session: ${rest}`;
  }
  const places = log.tops
    .map((top) => ({ top, files: files.filter((file) => file.top === top) }))
    .filter((place) => place.files.length || (flag !== "--diff" && log.moved.has(place.top)))
    .sort((a, b) => (a.top < b.top ? -1 : 1));
  if (!places.length) return "No changes logged in this session.";

  const [{ diffs, cut }, ...states] = await Promise.all([
    diffFiles(io, where, log.repos, files, flag === "--diff"),
    ...places.map(({ top }) => (log.repos.has(top) ? uncommitted(io, top) : undefined)),
  ]);
  const open = new Set<File>();
  places.forEach((place, i) => {
    const paths = new Set(states[i]);
    for (const file of place.files)
      // The log holds one line for a new folder with many files, with no blob.
      if (
        paths.has(file.path) ||
        (file.after === undefined && [...paths].some((path) => path.startsWith(`${file.path}/`)))
      )
        open.add(file);
  });
  const short = (path: string) =>
    `${path}/`.startsWith(`${where.home}/`) ? `~${path.slice(where.home.length)}` : path;
  const mark = (file: File) => `${status(file)} ${open.has(file) ? "*" : " "}`;

  if (flag === "--diff") {
    const parts = files.map((file) => {
      const diff = diffs.get(file);
      const head = row(`${mark(file)} ${short(file.path)}`, sizeOf(diff) || "no text to compare");
      return diff?.hunks ? `${head}\n${diff.hunks}` : head;
    });
    if (cut) parts.push("The diff is too long, so its end is missing. Give a smaller path.");
    return `Diff of this session${open.size ? " (* uncommitted)" : ""}:\n\n${parts.join("\n\n")}`;
  }

  const width = Math.max(...places.map(({ top }) => short(top).length));
  const digits = Math.max(...places.map(({ files }) => `${files.length}`.length));
  // The rows of all places share the columns: the name with the count, +, -, and the note.
  const blocks = places.map(({ top, files }) => {
    const sizes = files.map((file) => diffs.get(file));
    const left = files.filter((file) => open.has(file)).length;
    const count = `${`${files.length}`.padStart(digits)} ${files.length === 1 ? "file" : "files"}`;
    const head = {
      name: `  ${short(top).padEnd(width)}  ${count}`,
      added: sizes.reduce((sum, diff) => sum + (diff?.added ?? 0), 0),
      removed: sizes.reduce((sum, diff) => sum + (diff?.removed ?? 0), 0),
      note: row(
        left ? `${left} uncommitted` : "",
        // Such as a commit of files that the session did not change.
        files.length ? "" : "HEAD moved",
      ),
    };
    if (flag !== "--files") return [head];
    const list = files.map((file, i) => ({
      name: `    ${mark(file)} ${file.path.slice(`${top}/`.length)}`,
      added: sizes[i]?.added ?? 0,
      removed: sizes[i]?.removed ?? 0,
      note: sizes[i]?.binary ? "binary" : "",
    }));
    return [head, ...list];
  });
  const rows = blocks.flat();
  const wide = Math.max(...rows.map(({ name }) => name.length));
  const plus = Math.max(...rows.map(({ added }) => size({ added, removed: 0 }).length));
  const minus = Math.max(...rows.map(({ removed }) => size({ added: 0, removed }).length));
  const lines = blocks.map((block) =>
    block
      .map(({ name, added, removed, note }) => {
        const cells = [
          size({ added, removed: 0 }).padStart(plus),
          size({ added: 0, removed }).padStart(minus),
        ];
        return row(name.padEnd(wide), cells.filter(Boolean).join(" "), note);
      })
      .join("\n"),
  );
  const sectionOf = (top: string) =>
    !log.repos.has(top)
      ? "Outside a repository"
      : TEMPORARY.test(top)
        ? "Temporary repositories"
        : "Repositories";
  const sections = ["Repositories", "Temporary repositories", "Outside a repository"].flatMap(
    (title) => {
      const own = lines.filter((_, i) => sectionOf(places[i]!.top) === title);
      return own.length ? [`${title} (${own.length})\n${own.join(flag ? "\n\n" : "\n")}`] : [];
    },
  );
  // Claude Code puts the plugin name before the first line, so the sections start below it.
  const heading = `Files changed in this session${flag && open.size ? " (* uncommitted)" : ""}:`;
  return `${heading}\n\n${sections.join("\n\n")}`;
}
