/**
 * Records the files that an agent session changes, one log line per file per
 * tool call. The adapters pass in the file and process functions (`Io`):
 * hooks/register.ts (the Claude Code mod), pi.ts (pi and omp), and command.ts
 * (Codex). No Node import, so the mod can run it.
 *
 * This file knows no agent. The tool payloads of an agent become changes in
 * the file of that agent: claude.ts (Edit, Write, and NotebookEdit results),
 * codex.ts (apply_patch), and pi.ts and omp.ts.
 *
 * Log: ~/.local/state/agent-changes/<agent>/<session id>.tsv, one line per file:
 * start, end, tool, status (A, M, D), repo, path, line, before, after. The
 * line is the first changed line after the call, empty for D or when it is not
 * known. Before and after are the git blob IDs of the file around the call.
 * A shell call that moves HEAD of a repo, such as a commit, also gives a line
 * with status C, an empty path and line, and the commit IDs of HEAD before and
 * after the call; before is empty for the first commit of a repo.
 *
 * Objects: ~/.local/state/agent-changes/<agent>/<session id>/objects/, a git
 * object directory with the blobs of the snapshots and of each before and
 * after. It is beside the log, so a bind mount gives the host the blobs of a
 * container session too. It reads the repo objects as an alternate, so the
 * hook never writes to a repo.
 *
 * State: ~/.cache/track-session-changes/<agent>/<session id>/, with one git
 * index per repo, the repos found so far, a link to the index of each running
 * call, and for command.ts the pending calls.
 */

/** One changed file of one tool call. */
export interface Change {
  status: "A" | "M" | "D" | "C";
  /** Absolute path; "" for C. */
  path: string;
  /** First changed line after the call. Undefined for D or when not known. */
  line?: number;
  /** The repo top. Undefined when not looked up yet, "" outside a repo. */
  repo?: string;
  /** Blob ID of the file before the call. Undefined for A or when not known. */
  before?: string;
  /** Blob ID of the file after the call. Undefined for D or when not known. */
  after?: string;
  /**
   * The text before the call, for a tool that names its file. `recordFiles`
   * stores it as the before blob.
   */
  old?: string;
}

/**
 * The file and process functions of the core. Paths are absolute. A function
 * that fails returns undefined, false, or [] instead of throwing.
 */
export interface Io {
  /** The text of a regular file; undefined when it cannot be read. */
  read(path: string): Promise<string | undefined>;
  /** Writes a whole file, and makes its folders. */
  write(path: string, text: string): Promise<void>;
  /** Appends to a file, and makes its folders. */
  append(path: string, text: string): Promise<void>;
  exists(path: string): Promise<boolean>;
  /** The last change of a file or folder in ms; undefined when missing. */
  mtime(path: string): Promise<number | undefined>;
  /** The names in a folder; [] when it is missing. */
  list(dir: string): Promise<string[]>;
  /** The path with every link resolved; undefined when missing. */
  realpath(path: string): Promise<string | undefined>;
  /** What a path is itself, not what a link leads to. A missing path can give any value. */
  kind(path: string): Promise<"file" | "dir" | "link" | "other">;
  /** Makes a folder and its parents. */
  mkdir(path: string): Promise<void>;
  /** Copies a file, with its times: git trusts the stat data of the index. */
  copy(from: string, to: string): Promise<boolean>;
  /** Makes a hard link. */
  link(from: string, to: string): Promise<boolean>;
  rename(from: string, to: string): Promise<boolean>;
  /** Removes a file or a folder tree; nothing when missing. */
  remove(path: string): Promise<void>;
  /**
   * Runs a program with `env` over the environment of the agent and `stdin`
   * as its input. Drops stderr. `truncated` when the adapter kept only the
   * first part of stdout. Undefined when the program cannot start.
   */
  run(
    argv: string[],
    options?: { env?: Record<string, string>; stdin?: string },
  ): Promise<{ exitCode: number; stdout: string; truncated: boolean } | undefined>;
}

/** The log of one session: the home folder, the agent, and the session id. */
export interface Where {
  home: string;
  agent: string;
  session: string;
}

const DAY = 24 * 60 * 60 * 1000;
/** A log or a state directory that was not written for this long is deleted. */
const KEEP = 30 * DAY;
/** A pending call this old lost its end event, for example a denied call. */
const KEEP_PENDING = DAY;

// ── Paths ─────────────────────────────────────────────────────────────────────

/** `path` with `.` and `..` folded, and no empty part. */
function normalize(path: string): string {
  const parts: string[] = [];
  for (const part of path.split("/"))
    if (part === "..") parts.pop();
    else if (part !== "" && part !== ".") parts.push(part);
  return `/${parts.join("/")}`;
}
/** `file` against the absolute folder `dir`, as `path.resolve` does. */
export const resolve = (dir: string, file: string) =>
  normalize(file.startsWith("/") ? file : `${dir}/${file}`);
const dirname = (path: string) => path.slice(0, Math.max(path.lastIndexOf("/"), 0)) || "/";
const basename = (path: string) => path.slice(path.lastIndexOf("/") + 1);

const logRoot = (home: string) => `${home}/.local/state/agent-changes`;
const stateRoot = (home: string) => `${home}/.cache/track-session-changes`;

const logFile = ({ home, agent, session }: Where) => `${logRoot(home)}/${agent}/${session}.tsv`;
const stateDir = ({ home, agent, session }: Where) => `${stateRoot(home)}/${agent}/${session}`;
const objectsDir = ({ home, agent, session }: Where) =>
  `${logRoot(home)}/${agent}/${session}/objects`;

/** An agent, session, or call id becomes a file name, so it must not be a path. */
const safeName = (...names: string[]) =>
  names.every((name) => /^[\w.-]+$/.test(name) && !/^\.+$/.test(name));

/** The SHA-1 of the UTF-8 of `text`, in hex. */
async function sha1(text: string): Promise<string> {
  // TextEncoder always returns an ArrayBuffer view. The cast says so for the
  // test program, where the Claude Code TextEncoder meets the Node digest.
  const digest = await crypto.subtle.digest(
    "SHA-1",
    new TextEncoder().encode(text) as Uint8Array<ArrayBuffer>,
  );
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Makes `dir` unless it is there: a `$.fs.exists` costs less than a `mkdir`. */
async function ensureDir(io: Io, dir: string) {
  if (!(await io.exists(dir))) await io.mkdir(dir);
}

// ── Git ───────────────────────────────────────────────────────────────────────

/** The stdout of a git command in `top`; undefined when it fails. */
async function git(
  io: Io,
  top: string,
  args: string[],
  env: Record<string, string> = {},
): Promise<{ stdout: string; truncated: boolean } | undefined> {
  const ran = await io.run(["git", "-C", top, ...args], { env });
  return ran?.exitCode === 0 ? ran : undefined;
}

/** A git work tree, with the object directory and the index of the repo. */
interface Repo {
  top: string;
  objects: string;
  index: string;
}

/**
 * The repo that holds `dir`, in one git process. A missing `dir` counts from
 * its nearest parent that exists. The top keeps symlinks: `--show-toplevel`
 * resolves them, and then a Bash path would not match the tool path of the
 * same file. Only when a link leads to a folder below the top, no parent of
 * `dir` is the top, so the resolved one counts. No repo in `.git` or in a bare
 * repo: git gives no top there.
 */
async function repoAt(io: Io, dir: string): Promise<Repo | undefined> {
  while (!(await io.exists(dir)) && dirname(dir) !== dir) dir = dirname(dir);
  const out = await git(io, dir, [
    "rev-parse",
    "--show-cdup",
    "--path-format=absolute",
    "--git-path",
    "objects",
    "--git-path",
    "index",
    "--show-toplevel",
  ]);
  const [cdup = "", objects, index, toplevel] = out?.stdout.split("\n") ?? [];
  if (!objects || !index || !toplevel) return undefined;
  const top = resolve(dir, cdup);
  const same = cdup === "" || (await io.realpath(top)) === (await io.realpath(toplevel));
  return { top: same ? top : toplevel, objects, index };
}

/**
 * `repoAt` with a cache in `repos.json` of the session state, so a call starts
 * no `rev-parse` for a directory that an earlier call looked up. An entry
 * holds while `<top>/.git` exists and no directory between `dir` and the top
 * has a `.git`. A directory outside every repo is cached as null, which holds
 * while no directory from `dir` up to `/` has a `.git`, so a later `git init`
 * or clone there counts. The result maps each of `dirs` to its repo,
 * undefined outside a repo.
 */
async function cachedRepos(
  io: Io,
  state: string,
  dirs: string[],
): Promise<Map<string, Repo | undefined>> {
  if (dirs.length === 0) return new Map();
  const file = `${state}/repos.json`;
  let cache: Record<string, Repo | null> = {};
  try {
    cache = JSON.parse((await io.read(file)) ?? "{}") as Record<string, Repo | null>;
  } catch {
    // A broken cache is rebuilt.
  }
  const holds = async (dir: string, repo: Repo | null) => {
    if (repo && !(await io.exists(`${repo.top}/.git`))) return false;
    for (; dir !== repo?.top; dir = dirname(dir)) {
      if (await io.exists(`${dir}/.git`)) return false;
      if (dir === dirname(dir)) return !repo;
    }
    return true;
  };
  let changed = false;
  const repos = new Map<string, Repo | undefined>();
  for (const dir of dirs) {
    if (repos.has(dir)) continue;
    const known = cache[dir];
    let repo: Repo | undefined;
    if (known !== undefined && (await holds(dir, known))) repo = known ?? undefined;
    else {
      repo = await repoAt(io, dir);
      [cache[dir], changed] = [repo ?? null, true];
    }
    repos.set(dir, repo);
  }
  if (changed) {
    const tmp = `${file}.${crypto.randomUUID()}`;
    await io.write(tmp, JSON.stringify(cache));
    if (!(await io.rename(tmp, file))) await io.remove(tmp);
  }
  return repos;
}

/**
 * The environment that points git at the session object directory. The repo
 * objects stay readable as an alternate, and new objects go to the session.
 * The alternates are a list with colons, so a path with a colon needs quotes.
 */
const objectEnv = (objects: string, repo: Repo) => ({
  GIT_OBJECT_DIRECTORY: objects,
  GIT_ALTERNATE_OBJECT_DIRECTORIES: repo.objects.includes(":")
    ? `"${repo.objects.replace(/[\\"]/g, "\\$&")}"`
    : repo.objects,
});

// ── Blobs ─────────────────────────────────────────────────────────────────────

/**
 * Writes blobs to the session objects with `git hash-object -w`, in one git
 * start, and returns their IDs: `old` (the text of `file` before a call) first,
 * then `file` on disk. In a repo, git applies the filters of the attributes
 * to both, as `git add` does. Outside a repo, git writes no object, so a bare
 * repo in the session state takes the write, with no filters. An ID is
 * undefined when git fails: git prints the ID of `old` before it stops at a
 * `file` that is gone.
 */
async function storeBlobs(
  io: Io,
  where: Where,
  repo: Repo | undefined,
  file: string,
  { old, after }: { old?: string; after: boolean },
): Promise<{ before?: string; after?: string }> {
  if (old === undefined && !after) return {};
  const objects = objectsDir(where);
  const state = stateDir(where);
  await ensureDir(io, objects);
  let argv: string[];
  let env: Record<string, string>;
  if (repo) {
    argv = ["git", "-C", repo.top, "hash-object", "-w", `--path=${file}`];
    env = objectEnv(objects, repo);
  } else {
    const bare = `${state}/blobs.git`;
    // git init makes HEAD last of what git needs, and a parallel call can run it now.
    if (!(await io.exists(`${bare}/HEAD`)))
      await io.run(["git", "init", "-q", "--bare", "--template=", bare]);
    argv = ["git", `--git-dir=${bare}`, "hash-object", "-w", "--no-filters"];
    env = { GIT_OBJECT_DIRECTORY: objects };
  }
  if (old !== undefined) argv.push("--stdin");
  if (after) argv.push(file);
  const ran = await io.run(argv, { env, stdin: old ?? "" });
  const ids = ran?.stdout.split("\n").filter(Boolean) ?? [];
  return old === undefined ? { after: ids[0] } : { before: ids[0], after: ids[1] };
}

/**
 * Writes the files of a repo on disk as blobs, in one git start, and maps each
 * path to its ID. git stops at a file that it cannot read, so the files after
 * it go in one more start. A path with a newline gets no ID.
 */
async function storeFiles(
  io: Io,
  where: Where,
  repo: Repo,
  files: string[],
): Promise<Map<string, string>> {
  const objects = objectsDir(where);
  const env = objectEnv(objects, repo);
  await ensureDir(io, objects);
  const ids = new Map<string, string>();
  let rest = files.filter((file) => !file.includes("\n"));
  while (rest.length) {
    const ran = await io.run(["git", "-C", repo.top, "hash-object", "-w", "--stdin-paths"], {
      env,
      stdin: rest.map((file) => `${file}\n`).join(""),
    });
    if (!ran) break;
    const found = ran.stdout.split("\n").filter(Boolean);
    found.forEach((id, i) => ids.set(rest[i] ?? "", id));
    if (ran.exitCode === 0) break;
    rest = rest.slice(found.length + 1);
  }
  return ids;
}

/**
 * Writes the target texts of symbolic links as blobs, as `git add` does, and
 * maps each path to its ID. It adds the links to the index in `env`, which no
 * step reads after it.
 */
async function storeLinks(
  io: Io,
  top: string,
  env: Record<string, string>,
  links: string[],
): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  if (!links.length) return ids;
  // --replace: a link can take the place of a folder that the index still holds.
  const flags = ["--add", "--remove", "--replace", "-z", "--stdin"];
  const stdin = links.map((link) => `${link}\0`).join("");
  const ran = await io.run(["git", "-C", top, "update-index", ...flags], { env, stdin });
  // A failed update leaves the old index, which holds the blobs from before the call.
  if (ran?.exitCode !== 0) return ids;
  const args = ["--literal-pathspecs", "ls-files", "-s", "-z", "--", ...links];
  for (const entry of (await git(io, top, args, env))?.stdout.split("\0") ?? []) {
    // `120000 <id> 0\t<path>`, where 120000 is the mode of a link.
    const [, id = "", file = ""] = /^120000 (\S+) 0\t(.*)$/s.exec(entry) ?? [];
    if (id) ids.set(resolve(top, file), id);
  }
  return ids;
}

const COMMIT = /^[0-9a-f]{40}([0-9a-f]{24})?$/;

/**
 * The commit of HEAD, from the files of the repo, so that a call starts no
 * git: a detached HEAD, the loose ref, or the ref in packed-refs. Only a
 * reftable repo or a repo with no commit runs `git rev-parse`. Undefined for
 * a repo with no commit.
 */
async function headOf(io: Io, repo: Repo): Promise<string | undefined> {
  const head = (await io.read(`${dirname(repo.index)}/HEAD`))?.trim() ?? "";
  if (COMMIT.test(head)) return head;
  const ref = /^ref: (refs\/\S+)$/.exec(head)?.[1];
  // Refs other than HEAD live in the common git directory, above the objects.
  const common = dirname(repo.objects);
  if (ref) {
    const loose = (await io.read(`${common}/${ref}`))?.trim() ?? "";
    if (COMMIT.test(loose)) return loose;
    for (const line of ((await io.read(`${common}/packed-refs`)) ?? "").split("\n")) {
      const [id = "", name] = line.split(" ");
      if (name === ref && COMMIT.test(id)) return id;
    }
  }
  const out = await git(io, repo.top, ["rev-parse", "--verify", "-q", "HEAD"]);
  const id = out?.stdout.trim() ?? "";
  return COMMIT.test(id) ? id : undefined;
}

/**
 * The entries of `git status` for the paths whose work tree differs from an
 * index: `1 XY sub mH mI mW hH hI path`, where Y is the work tree against the
 * index, and `? path` for an untracked one. An entry with only a staged change
 * is left out.
 */
async function statusOf(io: Io, repo: Repo, env: Record<string, string>) {
  const args = "--no-optional-locks status --porcelain=v2 -z --untracked-files=all --no-renames";
  const status = await git(io, repo.top, [...args.split(" "), "--ignore-submodules=dirty"], env);
  const entries = status?.stdout.split("\0") ?? [];
  // The last entry of a cut output can be cut too.
  if (status?.truncated) entries.pop();
  return entries.filter((entry) => /^(1 .[^.]|\?) /.test(entry));
}

/**
 * Brings the session index of the repo up to date with the work tree, and
 * links it to `link`, the index of one call. Each session keeps one index per
 * repo, so `git add -A` hashes only the files whose stat changed since the
 * last call. It stores their blobs, so the end of the call can diff them.
 * Gives the status entries of the paths that git cannot add, such as a file
 * that it cannot read, or undefined when the snapshot failed.
 */
async function snapshot(
  io: Io,
  where: Where,
  repo: Repo,
  link: string,
): Promise<string[] | undefined> {
  const state = stateDir(where);
  const objects = objectsDir(where);
  const index = `${state}/index/${await sha1(repo.top)}`;
  await ensureDir(io, `${state}/index`);
  await ensureDir(io, objects);
  // Parallel calls share the index, so work on a copy and rename it back.
  // The name holds its time for the prune: a timeout can stop the hook here.
  const tmp = `${index}.${crypto.randomUUID()}.${Date.now()}`;
  let renamed = false;
  try {
    const from = (await io.exists(index)) ? index : repo.index;
    if ((await io.exists(from)) && !(await io.copy(from, tmp))) return undefined;
    const env = { ...objectEnv(objects, repo), GIT_INDEX_FILE: tmp };
    // Exit 1: git added all but the paths that it cannot add.
    const added = await io.run(["git", "-C", repo.top, "add", "-A", "--ignore-errors"], { env });
    if (added?.exitCode !== 0 && added?.exitCode !== 1) return undefined;
    const skipped = added.exitCode === 1 ? await statusOf(io, repo, env) : [];
    // A repo with no file has no index, and git reads a missing link as empty.
    if (!(await io.exists(tmp))) return skipped;
    // git replaces the index file on each write, so the link keeps this one.
    await ensureDir(io, dirname(link));
    if (!(await io.link(tmp, link)) && !(await io.copy(tmp, link))) return undefined;
    renamed = await io.rename(tmp, index);
    return skipped;
  } finally {
    if (!renamed) await io.remove(tmp);
  }
}

/** Reads the path of a `diff --git a/P b/P` header. Renames are off, so both sides match. */
export function headerPath(header: string): string {
  const rest = header.slice("diff --git ".length);
  if (!rest.startsWith('"')) return rest.slice(2, 2 + (rest.length - 5) / 2);
  // git C-quotes a path with a control character, a quote, or a backslash.
  const escapes: Record<string, number> = {
    a: 7,
    b: 8,
    t: 9,
    n: 10,
    v: 11,
    f: 12,
    r: 13,
  };
  const encoder = new TextEncoder();
  const bytes: number[] = [];
  for (let i = 1; i < rest.length && rest[i] !== '"'; i++) {
    const next = rest[i + 1] ?? "";
    if (rest[i] !== "\\") {
      const char = String.fromCodePoint(rest.codePointAt(i) ?? 0);
      bytes.push(...encoder.encode(char));
      i += char.length - 1;
    } else if (/[0-7]/.test(next)) {
      bytes.push(parseInt(rest.slice(i + 1, i + 4), 8));
      i += 3;
    } else {
      i++;
      bytes.push(escapes[next] ?? next.charCodeAt(0));
    }
  }
  return new TextDecoder().decode(new Uint8Array(bytes)).slice(2);
}

/** The first changed line of a `-U0` hunk. A pure deletion (`+c,0`) sits after line c. */
export function hunkLine(header: string): number | undefined {
  const match = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/.exec(header);
  if (!match) return undefined;
  return Number(match[1]) + (match[2] === "0" ? 1 : 0);
}

/**
 * Over this many new files in one call, the new files under a new folder are
 * logged as one A line of that folder: a `pnpm install` before `node_modules/`
 * was in .gitignore logged 22,098 files, and each scan of the log in Emacs
 * took seconds.
 */
const MAX_ADDED = 1000;

/**
 * The new folders of the work tree that hold one of `added`, as `git status`
 * gives them without `--untracked-files=all`. A nested repo also shows as a new
 * folder, but no new file of the call is in it, so it is left out.
 */
async function newFolders(
  io: Io,
  top: string,
  env: Record<string, string>,
  added: string[],
): Promise<string[] | undefined> {
  const status = await git(
    io,
    top,
    ["--no-optional-locks", "status", "--porcelain=v2", "-z", "--untracked-files=normal"],
    env,
  );
  if (!status || status.truncated) return undefined;
  return status.stdout
    .split("\0")
    .filter((entry) => entry.startsWith("? ") && entry.endsWith("/"))
    .map((entry) => resolve(top, entry.slice(2, -1)))
    .filter((folder) => added.some((file) => file.startsWith(`${folder}/`)));
}

/**
 * The first changed line of each tracked file that differs from the index in
 * `env`, or only of `paths`. The patch only adds the lines: when it fails or is
 * cut, the result is empty, and the paths still count.
 */
async function patchLines(
  io: Io,
  top: string,
  env: Record<string, string>,
  paths?: string[],
): Promise<Map<string, number | undefined>> {
  const lines = new Map<string, number | undefined>();
  const patch = await git(
    io,
    top,
    [
      "--literal-pathspecs",
      "-c",
      "core.quotePath=false",
      "diff-files",
      "--no-ext-diff",
      "--no-textconv",
      "--ignore-submodules=dirty",
      "--diff-filter=MT",
      "--src-prefix=a/",
      "--dst-prefix=b/",
      "-p",
      "-U0",
      ...(paths ? ["--", ...paths] : []),
    ],
    env,
  );
  if (!patch || patch.truncated) return lines;
  let file: string | undefined;
  for (const text of patch.stdout.split("\n")) {
    if (text.startsWith("diff --git ")) file = resolve(top, headerPath(text));
    else if (file !== undefined && text.startsWith("@@ ") && !lines.has(file))
      lines.set(file, hunkLine(text));
  }
  return lines;
}

/**
 * The files that differ between the index of a call and the work tree, with
 * the first changed line and the blobs of each. `git status` gives the paths
 * and the before blobs in one process, one `hash-object` writes the after
 * blobs, and a patch runs only when a tracked file changed. `skipped` holds the
 * entries that differed before the call too.
 */
async function diffCall(
  io: Io,
  where: Where,
  repo: Repo,
  link: string,
  skipped: string[] = [],
): Promise<Change[]> {
  const { top } = repo;
  const env = {
    ...objectEnv(objectsDir(where), repo),
    GIT_INDEX_FILE: link,
  };
  const before = new Set(skipped);
  const entries = (await statusOf(io, repo, env)).filter((entry) => !before.has(entry));
  let changes: Change[] = [];
  const add = (status: Change["status"], file: string, before?: string) =>
    changes.push({
      status,
      path: resolve(top, file),
      line: status === "A" ? 1 : undefined,
      repo: top,
      before: before && !/^0+$/.test(before) ? before : undefined,
    });
  for (const entry of entries) {
    // hI, field 7, is the blob of the file in the index of the call.
    // T, a type change such as a file that became a symlink, counts as M.
    // A nested repo shows as an untracked directory, `? dir/`, and is left out.
    const fields = entry.split(" ");
    if (entry.startsWith("1 "))
      add(fields[1]?.[1] === "D" ? "D" : "M", fields.slice(8).join(" "), fields[7]);
    else if (!entry.endsWith("/")) add("A", entry.slice(2));
  }
  const added = changes.filter((change) => change.status === "A").map(({ path }) => path);
  const folders = added.length > MAX_ADDED ? await newFolders(io, top, env, added) : undefined;
  if (folders?.length) {
    const inFolder = (path: string) => folders.some((folder) => path.startsWith(`${folder}/`));
    changes = changes.filter((change) => change.status !== "A" || !inFolder(change.path));
    for (const folder of folders) changes.push({ status: "A", path: folder, repo: top });
  }
  // git hash-object follows a link, and waits forever on a named pipe.
  const kinds = new Map(
    await Promise.all(
      changes
        .filter((change) => change.status !== "D")
        .map(async ({ path }) => [path, await io.kind(path)] as const),
    ),
  );
  const ofKind = (kind: string) => [...kinds.keys()].filter((path) => kinds.get(path) === kind);
  const ids = await storeFiles(io, where, repo, ofKind("file"));
  const modified = changes.filter((change) => change.status === "M");
  // git stops the patch at a path that it cannot read, so then only the good paths go in it.
  const good = modified.map(({ path }) => path).filter((path) => kinds.get(path) !== "other");
  const some = skipped.length > 0 || good.length < modified.length;
  const lines = good.length ? await patchLines(io, top, env, some ? good : undefined) : undefined;
  for (const change of modified) change.line = lines?.get(change.path);
  const links = await storeLinks(io, top, env, ofKind("link"));
  for (const change of changes) change.after = ids.get(change.path) ?? links.get(change.path);
  return changes;
}

// ── Log ───────────────────────────────────────────────────────────────────────

/**
 * Appends one line per change to the session log, in one write. A path with a
 * tab or a newline would break the fields of the log, so it gets no line.
 */
async function append(io: Io, where: Where, tool: string, start: Date, end: Date, all: Change[]) {
  const changes = all.filter((change) => !/[\t\n]/.test(`${change.repo}${change.path}`));
  if (changes.length === 0) return;
  const repos = await cachedRepos(
    io,
    stateDir(where),
    changes.filter((change) => change.repo === undefined).map((change) => dirname(change.path)),
  );
  const text = changes.map((change) => {
    const fields = [
      start.toISOString(),
      end.toISOString(),
      tool,
      change.status,
      change.repo ?? repos.get(dirname(change.path))?.top ?? "",
      change.path,
      change.line ?? "",
      change.before ?? "",
      change.after ?? "",
    ];
    return `${fields.join("\t")}\n`;
  });
  await io.append(logFile(where), text.join(""));
}

/** The repos that the session log names: the repos the session changed so far. */
async function touchedRepos(io: Io, where: Where): Promise<string[]> {
  const text = (await io.read(logFile(where))) ?? "";
  return [
    ...new Set(
      text
        .split("\n")
        .map((line) => line.split("\t")[4] ?? "")
        .filter(Boolean),
    ),
  ];
}

// ── The /session-changes command ──────────────────────────────────────────────

export const COMMAND = {
  name: "session-changes",
  description: "List the repositories and folders that this session changed",
};

/**
 * The text of `/session-changes`: each repo of the session log, or the folder of a file outside
 * every repo, with the number of its changed files, in the order of the first change.
 */
export async function places(io: Io, where: Where): Promise<string> {
  const text = await io.read(logFile(where));
  if (text === undefined && (await io.exists(logFile(where))))
    return `Cannot read the session log: ${logFile(where)}`;
  const found = new Map<string, { repo: boolean; files: Set<string>; moved: boolean }>();
  for (const line of (text ?? "").split("\n")) {
    const [, , , status, repo = "", path = ""] = line.split("\t");
    if (!repo && !path) continue;
    const top = repo || dirname(path);
    const place = found.get(top) ?? { repo: repo !== "", files: new Set(), moved: false };
    // A folder can become a repo during the session.
    place.repo ||= repo !== "";
    if (status === "C") place.moved = true;
    else place.files.add(path);
    found.set(top, place);
  }
  if (!found.size) return "No changes logged in this session.";
  const rows = [...found].map(([top, { repo, files, moved }]) => {
    const name = `${top}/`.startsWith(`${where.home}/`) ? `~${top.slice(where.home.length)}` : top;
    const notes = [`${files.size} ${files.size === 1 ? "file" : "files"}`];
    if (moved) notes.push("HEAD moved");
    if (!repo) notes.push("not in a repository");
    return [name, notes.join(", ")] as const;
  });
  const width = Math.max(...rows.map(([name]) => name.length));
  // Claude Code puts the plugin name before the first line, so the rows start on the next one.
  return [
    "Files changed in this session:",
    "",
    ...rows.map(([name, notes]) => `${name.padEnd(width)}  ${notes}`),
  ].join("\n");
}

// ── Tools with a path in the input ────────────────────────────────────────────

/**
 * The first line that differs between two texts, for a pi or omp write. Lines
 * removed at the end give the line after the last one that is left, as a pure
 * deletion in `hunkLine`. Undefined when the texts are equal.
 */
export function changedLine(before: string, after: string): number | undefined {
  if (before === after) return undefined;
  const old = before.split("\n");
  const now = after.split("\n");
  let line = 0;
  while (line < old.length && line < now.length && old[line] === now[line]) line++;
  return line + 1;
}

/** `path` of a file in `repo`, or its path in that repo when it goes through a link to a folder. */
async function pathIn(io: Io, repo: Repo | undefined, path: string): Promise<string> {
  if (!repo || path.startsWith(`${repo.top === "/" ? "" : repo.top}/`)) return path;
  const dir = await io.realpath(dirname(path));
  return dir ? resolve(dir, basename(path)) : path;
}

/**
 * Logs the files that a tool named in its input. Such a tool needs no
 * snapshot. The file on disk is the after blob of a change, and its `old` text
 * the before blob, so the adapter gives no `old` for a file that is not UTF-8.
 */
export async function recordFiles(
  io: Io,
  where: Where,
  tool: string,
  start: Date,
  end: Date,
  changes: Change[],
) {
  if (!safeName(where.agent, where.session)) return;
  const repos = await cachedRepos(
    io,
    stateDir(where),
    changes.map((change) => dirname(change.path)),
  );
  for (const change of changes) {
    const repo = repos.get(dirname(change.path));
    change.repo ??= repo?.top ?? "";
    change.path = await pathIn(io, repo, change.path);
    const known = change.status === "A" || change.before !== undefined;
    const blobs = await storeBlobs(io, where, repo, change.path, {
      old: known ? undefined : change.old,
      after: change.status !== "D" && change.after === undefined,
    });
    change.after ??= blobs.after;
    change.before ??= blobs.before;
  }
  await append(io, where, tool, start, end, changes);
}

/**
 * Logs the files that changed after their last log line, when a formatter ran after the call
 * that the line logs: the format at the end of a Claude Code REPL block, see
 * format-code/deferred.ts. For each file whose last line ended at `since` or later, and whose
 * text on disk is no longer the after blob of that line, it logs an M line of the tool `Format`.
 * Its before blob is that after blob, so the package joins the two lines. A link that a Bash
 * call logged is left out: its blob is the target text, and no formatter changes that.
 * shortcut: any write between the line and this run counts as the format, also an editor save
 * in that window. Upgrade path: format-code names the files that it changed.
 */
export async function reconcile(io: Io, where: Where, since: Date, end = new Date()) {
  if (!safeName(where.agent, where.session)) return;
  const from = since.toISOString();
  // The last line of each path. An ISO time in UTC sorts as text.
  const last = new Map<string, { stop: string; tool: string; after: string }>();
  for (const line of ((await io.read(logFile(where))) ?? "").split("\n")) {
    const [, stop = "", tool = "", status, , path = "", , , after = ""] = line.split("\t");
    if (path && status !== "C") last.set(path, { stop, tool, after });
  }
  const files: string[] = [];
  for (const [path, { stop, tool, after }] of last) {
    if (!after || stop < from) continue;
    const kind = await io.kind(path);
    if (kind === "file" || (kind === "link" && tool !== "Bash")) files.push(path);
  }
  if (!files.length) return;
  const repos = await cachedRepos(io, stateDir(where), files.map(dirname));
  // Two folders of one repo give two equal objects, so the top is the key.
  const byRepo = new Map<string, { repo?: Repo; paths: string[] }>();
  for (const path of files) {
    const repo = repos.get(dirname(path));
    const group = byRepo.get(repo?.top ?? "") ?? { repo, paths: [] };
    group.paths.push(path);
    byRepo.set(repo?.top ?? "", group);
  }
  const changes: Change[] = [];
  for (const { repo, paths } of byRepo.values()) {
    // One git start per repo; a file outside every repo goes alone.
    const ids = repo ? await storeFiles(io, where, repo, paths) : undefined;
    for (const path of paths) {
      const before = last.get(path)?.after ?? "";
      const after = ids
        ? ids.get(path)
        : (await storeBlobs(io, where, undefined, path, { after: true })).after;
      if (!after || after === before) continue;
      const diff = repo
        ? await git(
            io,
            repo.top,
            ["diff", "--no-ext-diff", "--no-textconv", "-U0", before, after],
            objectEnv(objectsDir(where), repo),
          )
        : undefined;
      const hunk = diff?.stdout.split("\n").find((text) => text.startsWith("@@ "));
      changes.push({
        status: "M",
        path,
        repo: repo?.top ?? "",
        line: hunk ? hunkLine(hunk) : undefined,
        before,
        after,
      });
    }
  }
  await append(io, where, "Format", since, end, changes);
}

// ── Tools without a path: Bash and apply_patch ────────────────────────────────

/**
 * The snapshots of a running call: its start, and the index link, the paths
 * that git could not add, and the commit of HEAD of each repo.
 */
export interface Pending {
  start: string;
  repos: (Repo & { link: string; skipped?: string[]; head?: string })[];
}

/** The variable that sets which folders of a Bash command `commandDirs` gives. */
export const BASH_PATHS = "TRACK_SESSION_CHANGES_BASH_PATHS";

/**
 * The folders that a Bash command names, so that `beginCall` also snapshots
 * their repos. `setting` is the value of `BASH_PATHS`:
 * - `off`: none.
 * - `cd`, also when unset or unknown: the target of each `cd` or `pushd` at
 *   the start of a command, and of each `git -C`.
 * - `absolute`: also the folder of each word that starts with `/`, `~/`, or
 *   `$HOME/`, also as the value of a `--flag=`.
 * - `all`: also the folder of each other word with a `/`.
 * A relative word counts from `cwd`, or from the last `cd` before it. A word
 * that ends in `/` is the folder itself. A glob counts up to its first `*`,
 * `?`, `[`, or `{`. A word with another `$`, a backtick, or `://` is skipped.
 * shortcut: a word split, not a shell parser: a quote inside a word splits
 * it, and heredoc text counts as commands. A wrong folder costs one cached
 * lookup. Upgrade path: a shell parser such as tree-sitter-bash.
 */
export function commandDirs(
  command: unknown,
  cwd: string,
  home: string,
  setting: string | undefined,
): string[] {
  const scope = setting === "off" || setting === "absolute" || setting === "all" ? setting : "cd";
  if (typeof command !== "string" || scope === "off") return [];
  const words = [...command.matchAll(/"([^"]*)"|'([^']*)'|([^\s;&|()<>"']+)|([;&|()<>\n]+)/g)].map(
    ([, double, single, bare, op]) => ({
      text: double ?? single ?? bare ?? "",
      op: op !== undefined,
    }),
  );
  const path = (text: string) => {
    const full = text.replace(/^(~|\$HOME|\$\{HOME\})(?=\/|$)/, home);
    return /[$`]|:\/\//.test(full) ? "" : full.replace(/[*?[{].*$/, "");
  };
  const dirs = new Set<string>();
  let base = cwd;
  for (let i = 0; i < words.length; i++) {
    const { text, op } = words[i]!;
    if (op) continue;
    const start = i === 0 || words[i - 1]!.op;
    const skip = start && (text === "cd" || text === "pushd") ? 1 : 0;
    const target = skip
      ? words[i + 1]
      : text === "git" && words[i + 1]?.text === "-C" && words[i + 2];
    if (target) {
      const dir = !target.op && !target.text.startsWith("-") && path(target.text);
      if (dir) {
        dirs.add(resolve(base, dir));
        if (skip) base = resolve(base, dir);
      }
      i += skip || 2;
      continue;
    }
    if (scope === "cd") continue;
    const file = path(text.replace(/^-[\w-]*=/, ""));
    if (!file.includes("/") || (!file.startsWith("/") && scope !== "all")) continue;
    dirs.add(file.endsWith("/") ? resolve(base, file) : dirname(resolve(base, file)));
  }
  return [...dirs];
}

/**
 * Snapshots the repos that a call can change, before it runs: the repo of
 * `cwd`, the repos of the files `paths` and of the folders `folders`, and the
 * repos the session changed so far. The adapter keeps the result until the
 * end of the call. A link name holds its time, which the prune reads.
 */
export async function beginCall(
  io: Io,
  where: Where,
  cwd: string,
  paths: string[] = [],
  folders: string[] = [],
): Promise<Pending | undefined> {
  if (!safeName(where.agent, where.session)) return undefined;
  const state = stateDir(where);
  const dirs = [cwd, ...paths.map(dirname), ...folders];
  const repos = new Map<string, Repo>();
  for (const repo of (
    await cachedRepos(io, state, [...dirs, ...(await touchedRepos(io, where))])
  ).values()) {
    if (!repo) continue;
    // One repo can have two names, such as /tmp and /private/tmp on macOS.
    const real = (await io.realpath(repo.top)) ?? repo.top;
    if (!repos.has(real)) repos.set(real, repo);
  }
  const pending: Pending = { start: new Date().toISOString(), repos: [] };
  const id = crypto.randomUUID();
  for (const repo of repos.values()) {
    const n = pending.repos.length;
    const link = `${state}/calls/${id}.${n}.${Date.now()}.index`;
    const skipped = await snapshot(io, where, repo, link);
    if (skipped) pending.repos.push({ ...repo, link, skipped, head: await headOf(io, repo) });
  }
  return pending.repos.length ? pending : undefined;
}

/** Removes the index links of a call that did not run, such as a denied call. */
export async function dropCall(io: Io, pending: Pending | undefined) {
  for (const { link } of pending?.repos ?? []) await io.remove(link);
}

/**
 * Compares the work tree with the index of each repo from `beginCall` and logs
 * the difference, and a C line for each repo whose HEAD moved. With `named`,
 * the call named its files (apply_patch): only those are logged, and the
 * snapshot gives their lines and blobs. A named file outside the snapshot
 * repos gets line 1 for A and no line for M, and no before blob.
 * shortcut: HEAD that moved in the window of the call counts for the call,
 * also a commit from a terminal or a parallel call in that window, and two
 * parallel calls of the session both log a commit in their windows. Upgrade
 * path: the reflog of each repo, which names the command of each move.
 */
export async function endCall(
  io: Io,
  where: Where,
  pending: Pending | undefined,
  tool: string,
  named?: Change[],
) {
  if (!safeName(where.agent, where.session)) return;
  const end = new Date();
  const start = pending ? new Date(pending.start) : end;
  const changes: Change[] = [];
  const moves: Change[] = [];
  for (const { link, skipped, head, ...repo } of pending?.repos ?? []) {
    changes.push(...(await diffCall(io, where, repo, link, skipped)));
    await io.remove(link);
    // A HEAD that goes away, as in `git checkout --orphan`, is no commit.
    const now = named ? undefined : await headOf(io, repo);
    if (now && now !== head)
      moves.push({ status: "C", path: "", repo: repo.top, before: head, after: now });
  }
  if (!named) return append(io, where, tool, start, end, [...changes, ...moves]);
  const found = new Map(changes.map((change) => [change.path, change]));
  const repos = await cachedRepos(
    io,
    stateDir(where),
    named.map((change) => dirname(change.path)),
  );
  for (const change of named) {
    const repo = repos.get(dirname(change.path));
    change.repo ??= repo?.top ?? "";
    change.path = await pathIn(io, repo, change.path);
    const snap = found.get(change.path);
    change.before ??= snap?.before;
    if (change.status === "D") continue;
    change.line ??= snap?.line ?? (change.status === "A" ? 1 : undefined);
    change.after ??= snap?.after;
    change.after ??= (await storeBlobs(io, where, undefined, change.path, { after: true })).after;
  }
  await append(io, where, tool, start, end, named);
}

/**
 * The file that holds a pending call between two runs of command.ts.
 * Undefined for an id that is not a safe file name.
 */
export const pendingFile = (where: Where, callId: string) =>
  safeName(where.agent, where.session, callId) ? `${stateDir(where)}/pending/${callId}` : undefined;

// ── Prune ─────────────────────────────────────────────────────────────────────

/**
 * Deletes the logs and the session state of all agents that were not written
 * for 30 days, and the pending calls and the index copies of stopped snapshots
 * that are older than one day. The objects of a session go when both its log
 * and its state are gone. A snapshot renames a file in index/, and command.ts
 * adds and removes one in pending/, so the newest mtime of the session
 * directory and these two is its last use. The index of a call in calls/ is a
 * link that keeps the mtime of the index, so its age is the time in its name.
 * A link with no time in its name is from before the mod, and goes at once.
 */
export async function prune(io: Io, home: string, now = Date.now()) {
  const logs = logRoot(home);
  const states = stateRoot(home);
  const age = async (path: string) => now - ((await io.mtime(path)) ?? 0);
  for (const agent of await io.list(logs))
    for (const name of await io.list(`${logs}/${agent}`)) {
      const log = `${logs}/${agent}/${name}`;
      if (name.endsWith(".tsv") && (await age(log)) > KEEP) await io.remove(log);
    }
  for (const agent of await io.list(states))
    for (const name of await io.list(`${states}/${agent}`)) {
      const session = `${states}/${agent}/${name}`;
      const ages = [
        await age(session),
        await age(`${session}/index`),
        await age(`${session}/pending`),
      ];
      if (Math.min(...ages) > KEEP) {
        await io.remove(session);
        continue;
      }
      for (const call of await io.list(`${session}/pending`))
        if ((await age(`${session}/pending/${call}`)) > KEEP_PENDING)
          await io.remove(`${session}/pending/${call}`);
      for (const call of await io.list(`${session}/calls`)) {
        const made = Number(/\.(\d+)\.index$/.exec(call)?.[1] ?? 0);
        if (now - made > KEEP_PENDING) await io.remove(`${session}/calls/${call}`);
      }
      // `<hash>.<id>.<ms>` is the copy of a running snapshot, and git can lock it.
      for (const copy of await io.list(`${session}/index`)) {
        const made = /\.(\d+)(\.lock)?$/.exec(copy)?.[1];
        if (made && now - Number(made) > KEEP_PENDING) await io.remove(`${session}/index/${copy}`);
      }
    }
  // containers/ holds the logs of each container, which its own prune keeps.
  for (const agent of await io.list(logs))
    if (agent !== "containers")
      for (const session of await io.list(`${logs}/${agent}`)) {
        const dir = `${logs}/${agent}/${session}`;
        if (
          (await io.exists(`${dir}/objects`)) &&
          !(await io.exists(`${dir}.tsv`)) &&
          !(await io.exists(stateDir({ home, agent, session })))
        )
          await io.remove(dir);
      }
}
