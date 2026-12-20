// Space folders: each machine's folder list, the rules that fill a folder, and the file that keeps
// them. Ideas and code from herdr-space-folders (MIT, see the README.md of compact-spaces). chezmoi
// copies this file into compact-spaces and compact-menu.
import { spaces, machines, run, exec, appHome, home, shared, setShared, checking } from "herdr";

// shared(KEY): machine ("" is this computer) -> { list: [{ id, name, color, path, match, folded }],
// of: { spaceId: folderId, or "" for dragged out }, at }, with the space ids that machine knows.
// The sidebar, the folder menu and the edit dialog are separate copies; they share this state.
const KEY = "compact-spaces.folders";
const NEW = "compact-spaces.new";
const mkey = (machine) => machine ?? "";
const all = () => shared(KEY) ?? {};
export const folders = (machine) => all()[mkey(machine)] ?? { list: [], of: {} };
export const localId = (s) => (s.machine ? s.id.slice(s.machine.length + 1) : s.id);

// The file of a machine. Here it is in the app home: each Herdr instance has its own core session
// and space ids, so each keeps its own folders. Another machine keeps one file in its home, for
// every screen that shows its spaces. The shell gets the path as $1 (empty: that default).
const pathArg = (machine) => (machine ? "" : `${appHome()}/compact-spaces.json`);
const FILE = 'f="${1:-$HOME/.config/herdr-compact-spaces.json}"';

async function read(machine) {
  const r = await exec("sh", ["-c", `${FILE}; cat "$f" 2>/dev/null`, "sh", pathArg(machine)], {
    on: machine,
  });
  try {
    const d = JSON.parse(r.stdout);
    return {
      list: Array.isArray(d.list) ? d.list : [],
      of: d.of && typeof d.of === "object" ? d.of : {},
      at: Number(d.at) || 0,
    };
  } catch {
    return null;
  }
}

export function save(machine, data) {
  const next = { list: data.list, of: known(machine, data.of), at: Date.now() };
  setShared(KEY, { ...all(), [mkey(machine)]: next });
  const write = `${FILE}; mkdir -p "$(dirname "$f")" && printf '%s\\n' "$2" > "$f.tmp" && mv "$f.tmp" "$f"`;
  exec("sh", ["-c", write, "sh", pathArg(machine), JSON.stringify(next)], {
    on: machine,
  }).catch(() => null);
}

// of without the spaces that closed. Only once the machine's spaces are loaded: before that,
// spaces() lacks them all.
function known(machine, of) {
  if (machines().find((m) => (m.name ?? null) === machine)?.layout !== "ready") return of;
  const ids = new Set(
    spaces()
      .filter((s) => (s.machine ?? null) === machine)
      .map(localId),
  );
  return Object.fromEntries(Object.entries(of).filter(([id]) => ids.has(id)));
}

// Read each machine's file now and every 15 s: another screen may have changed it. A newer copy
// here (a save on its way) wins. herdr-app check runs init for real: it reads no file.
export function startFolders(v, cx) {
  if (checking()) return;
  const load = (cx) =>
    cx.spawn(async (cx) => {
      const names = [null, ...v.machines.filter((m) => m.state === "connected").map((m) => m.name)];
      for (const m of names) {
        const got = await read(m).catch(() => null);
        const now = all()[mkey(m)];
        if (got && (!now || got.at > now.at)) setShared(KEY, { ...all(), [mkey(m)]: got });
      }
      cx.notify();
    });
  load(cx);
  cx.timer.every(15000, load);
}

// A rule of "Collect spaces from" takes a folder and everything in it. "~" is any home, "*" any one
// folder name, and a rule that starts with neither "/" nor "~" is a folder name at any depth.
export function rule(pattern) {
  const p = pattern.trim().replace(/\/+$/, "");
  if (!p) return null;
  const body = p
    .replace(/^~/, "\x00")
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join("[^/]*")
    .replace("\x00", "(?:/home/[^/]+|/Users/[^/]+|/root)");
  return new RegExp(`${/^[/~]/.test(p) ? "^" : "(?:^|/)"}${body}(?:/|$)`);
}

// How deep into the path a folder's rules reach, 0 when none match: ~/code/client beats ~/code.
export const reach = (f, path) =>
  !path
    ? 0
    : Math.max(
        0,
        ...(f.match ?? "").split(",").map((p) => {
          const m = rule(p)?.exec(path);
          return m ? 1 + m.index + m[0].replace(/\/$/, "").length : 0;
        }),
      );

// The id of the folder whose rules reach deepest, the first one on a tie, or null.
export function deepest(list, score) {
  let best = null;
  let most = 0;
  for (const f of list) {
    const n = score(f);
    if (n > most) {
      best = f;
      most = n;
    }
  }
  return best?.id ?? null;
}

// The folder of space s: where it was dragged ("" is out of every folder), else the folder whose
// rules reach deepest into path, the folder it works in.
export function folderOf(s, { list, of }, path) {
  const id = of[localId(s)];
  if (id !== undefined) return list.some((f) => f.id === id) ? id : null;
  return deepest(list, (f) => reach(f, path));
}

const change = (machine, fn) => save(machine, fn(folders(machine)));
const edit = (machine, id, fn) =>
  change(machine, (f) => ({ ...f, list: f.list.map((x) => (x.id === id ? fn(x) : x)) }));
export const paint = (machine, id, color) => edit(machine, id, (x) => ({ ...x, color }));
export const toggle = (machine, id) => edit(machine, id, (x) => ({ ...x, folded: !x.folded }));
export const removeFolder = (machine, id) =>
  change(machine, (f) => ({
    list: f.list.filter((x) => x.id !== id),
    of: Object.fromEntries(Object.entries(f.of).filter(([, v]) => v !== id)),
  }));

// Folder from to the place of folder to.
export function reorder(machine, from, to) {
  change(machine, (f) => {
    const list = [...f.list];
    const i = list.findIndex((x) => x.id === from);
    const j = list.findIndex((x) => x.id === to);
    if (i >= 0 && j >= 0) list.splice(j, 0, ...list.splice(i, 1));
    return { ...f, list };
  });
}

// Name, start folder and rules from the edit dialog; a new folder is made only now.
export function setFolder(machine, id, fresh, { name, path, match }) {
  change(machine, (f) => {
    const list =
      fresh && !f.list.some((x) => x.id === id)
        ? [...f.list, { id, name: "New folder", folded: false }]
        : f.list;
    return {
      ...f,
      list: list.map((x) => (x.id === id ? { ...x, name: name || x.name, path, match } : x)),
    };
  });
}

// Space s into folder id, or out of its folder with null: "" keeps it out of a folder whose rules
// take it. path: the folder it works in.
export function drop(s, id, path) {
  const machine = s.machine ?? null;
  const f = folders(machine);
  if (id && !f.list.some((x) => x.id === id)) return;
  const of = { ...f.of };
  if (id) of[localId(s)] = id;
  else if (folderOf(s, f, path)) of[localId(s)] = "";
  else delete of[localId(s)];
  if (of[localId(s)] !== f.of[localId(s)]) save(machine, { ...f, of });
}

// The rows under Move to folder in the space menu: the folders the list shows but the space's own
// one, then No folder (id null) for a space in a folder.
export const moveRows = (shown, own) => [
  ...shown.filter((f) => f.id !== own).map(({ id, name }) => ({ id, name })),
  ...(own ? [{ id: null, name: "No folder" }] : []),
];

// A machine's home, asked once, for a start folder written with "~".
const homes = {};
async function expand(machine, path) {
  if (!path?.startsWith("~")) return path;
  homes[mkey(machine)] ??= machine
    ? (await exec("sh", ["-c", 'printf %s "$HOME"'], { on: machine })).stdout.trim()
    : home();
  return homes[mkey(machine)] + path.slice(1);
}

// A new space for folder id, in its start folder; with id null, a space in no folder. Herdr names
// no id back, so adopt() gives the first space that appears its folder. machine null is this
// computer ("" for Herdr); undefined (the + of the Spaces header) lets Herdr pick.
export async function newSpaceIn(machine, id) {
  setShared(NEW, { machine, id, before: spaces().map((s) => s.id), until: Date.now() + 60000 });
  const path = id && folders(machine).list.find((f) => f.id === id)?.path;
  const folder = path ? await expand(machine, path).catch(() => null) : null;
  run("space.new", {
    ...(machine === undefined ? {} : { machine: machine ?? "" }),
    ...(folder ? { folder } : {}),
  });
}

// The space that newSpaceIn() made, put in its folder. Returns its id (also for no folder), so the
// caller does not also place it under the space in front.
export function adopt(sp, now) {
  const want = shared(NEW);
  if (!want) return null;
  const on = (s) => !want.id || (s.machine ?? null) === (want.machine ?? null);
  const before = new Set(want.before);
  const fresh = sp.find((s) => !before.has(s.id) && on(s));
  if (fresh || now > want.until) setShared(NEW, null);
  if (!fresh) return null;
  const f = folders(want.machine);
  if (f.list.some((x) => x.id === want.id))
    save(want.machine, { ...f, of: { ...f.of, [localId(fresh)]: want.id } });
  return fresh.id;
}

// Self-check of the rules, run by herdr-app check.
export function selfCheck() {
  const ok = (cond, what) => {
    if (!cond) throw new Error("compact-spaces folders self-check: " + what);
  };
  ok(rule("~/code").test("/Users/example/code/api"), "~ is any home");
  ok(rule("~/code").test("/home/example/code"), "a rule takes the folder itself");
  ok(!rule("~/code").test("/Users/example/codex"), "a rule takes whole folder names");
  ok(
    rule("acme").test("/srv/acme/api") && !rule("acme").test("/srv/acme-web"),
    "a bare name at any depth",
  );
  ok(rule("~/code/client-*").test("/Users/example/code/client-acme/web"), "* is one folder name");
  ok(rule(" ") === null, "an empty rule");
  const a = { id: "a", match: "~/code" };
  const b = { id: "b", match: "~/code/client, acme" };
  ok(
    deepest([a, b], (f) => reach(f, "/Users/example/code/client/api")) === "b",
    "the deepest rule wins",
  );
  ok(
    deepest([a, b], (f) => reach(f, "/Users/example/code/api")) === "a",
    "a shallower rule still takes it",
  );
  ok(deepest([a, b], (f) => reach(f, "/tmp")) === null, "no rule matches");
  const data = { list: [a, b], of: { s1: "", s2: "a", s3: "gone" } };
  ok(folderOf({ id: "s1" }, data, "/Users/example/code/client") === null, "dragged out stays out");
  ok(folderOf({ id: "s2" }, data, "/tmp") === "a", "dragged in beats the rules");
  ok(
    folderOf({ id: "s3" }, data, "/Users/example/code") === null,
    "a deleted folder holds nothing",
  );
  ok(folderOf({ id: "vm/s2", machine: "vm" }, data, null) === "a", "a remote space by its own id");
  const names = (rows) => rows.map((x) => x.name).join(" ");
  const shown = [
    { id: "a", name: "A" },
    { id: "b", name: "B" },
  ];
  ok(names(moveRows(shown, "a")) === "B No folder", "the other folders, then out of its own");
  ok(names(moveRows(shown, null)) === "A B", "a space in no folder has no way out");
  ok(moveRows(shown, "a")[1].id === null, "No folder is id null");
}
