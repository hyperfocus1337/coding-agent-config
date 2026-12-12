// Sidebar tabs: named sets of spaces, such as Personal and Work. The spaces and agents lists show
// the spaces of the selected tab. A space is in one tab; a space in no tab is in the first one. The
// switch sidebar_tabs of the layout turns them on. compact-agents has a chezmoi copy of this file.
import { spaces, machines, shared, setShared, layoutOptions, run } from "herdr";
import { appHome, exec, readTextFile, watchFolder, checking } from "herdr";

const KEY = "compact-spaces.tabs";
const START = [
  { id: "t1", name: "Personal" },
  { id: "t2", name: "Work" },
];

// { list: [{ id, name }], of: { spaceId: tabId }, active: tabId, last: { tabId: spaceId }, prev: tabId }
export function tabs(raw = shared(KEY)) {
  const list = Array.isArray(raw?.list) && raw.list.length ? raw.list : START;
  return {
    list,
    of: raw?.of ?? {},
    active: list.some((x) => x.id === raw?.active) ? raw.active : list[0].id,
    last: raw?.last ?? {},
    // The tab that showed before the active one, for the toggle key.
    prev: raw?.prev ?? null,
  };
}
const save = (s) => setShared(KEY, s);

export const tabsOn = () => layoutOptions().sidebar_tabs === true;

// The tab of space id.
export const tabOf = (s, id) => (s.list.some((x) => x.id === s.of[id]) ? s.of[id] : s.list[0].id);

// Whether the lists show space id; every space while the tabs are off.
export function showing() {
  if (!tabsOn()) return () => true;
  const s = tabs();
  return (id) => tabOf(s, id) === s.active;
}

// Show tab id, with the space last in front in it, else its first space.
export function selectTab(id) {
  const s = tabs();
  if (!s.list.some((x) => x.id === id)) return;
  const mine = spaces().filter((w) => tabOf(s, w.id) === id);
  const to = mine.find((w) => w.id === s.last[id]) ?? mine[0];
  save(id === s.active ? s : { ...s, active: id, prev: s.active });
  if (to && !to.active) run("space.select", { id: to.id });
}

// Tab n (1 = first): the keys and the Raycast scripts.
export function selectTabAt(n) {
  const x = tabs().list[n - 1];
  if (x && tabsOn()) selectTab(x.id);
}

// The id of the tab by places (1 right, -1 left) from the active one, round the ends.
export function stepId(s, by) {
  const n = s.list.length;
  const i = s.list.findIndex((x) => x.id === s.active);
  return s.list[(((i + by) % n) + n) % n].id;
}

// The tab that showed before, else the next one.
export function toggleId(s) {
  return s.prev !== s.active && s.list.some((x) => x.id === s.prev) ? s.prev : stepId(s, 1);
}

// The keys: tab-next, tab-prev and tab-toggle.
export function stepTab(by) {
  if (tabsOn()) selectTab(stepId(tabs(), by));
}
export function toggleTab() {
  if (tabsOn()) selectTab(toggleId(tabs()));
}

// The tabs under Move to tab in the folder and space menus: all but the shown one.
export function otherTabs() {
  const s = tabs();
  return tabsOn() ? s.list.filter((x) => x.id !== s.active) : [];
}

// Space id and the worktree rows under it in seen (v.seen of order.js): a worktree shows in the
// tab of its checkout, so it moves with it. A worktree row gives only itself.
export function withTrees(seen, id) {
  const i = seen.findIndex((e) => e.id === id);
  const out = [id];
  if (i < 0 || seen[i].tree) return out;
  for (let j = i + 1; seen[j]?.tree; j++) out.push(seen[j].id);
  return out;
}

export function moveToTab(ids, tab) {
  const s = tabs();
  save({ ...s, of: { ...s.of, ...Object.fromEntries(ids.map((id) => [id, tab])) } });
}

// Tab from to the place of tab to, as for folders. A space with no tab of its own is in the first
// tab, so each space of ids gets the tab it is in now: a new first tab does not take those spaces.
export function moved(s, from, to, ids) {
  const list = [...s.list];
  const i = list.findIndex((x) => x.id === from);
  const j = list.findIndex((x) => x.id === to);
  if (i < 0 || j < 0 || i === j) return s;
  list.splice(j, 0, ...list.splice(i, 1));
  return {
    ...s,
    list,
    of: { ...s.of, ...Object.fromEntries(ids.map((id) => [id, tabOf(s, id)])) },
  };
}

// A drag of a tab onto another one, and Move left and Move right of the tab menu.
export function moveTab(from, to) {
  const s = tabs();
  const next = moved(
    s,
    from,
    to,
    spaces().map((w) => w.id),
  );
  if (next !== s) save(next);
}

// A new tab is made only when its dialog is saved.
export function setTab(id, name) {
  const s = tabs();
  const list = s.list.some((x) => x.id === id)
    ? s.list.map((x) => (x.id === id ? { ...x, name } : x))
    : [...s.list, { id, name }];
  save({ ...s, list });
}

// Its spaces go to the first tab that stays. The last tab stays.
export function removeTab(id) {
  const s = tabs();
  if (s.list.length < 2) return;
  const of = Object.fromEntries(Object.entries(s.of).filter(([, t]) => t !== id));
  const last = Object.fromEntries(Object.entries(s.last).filter(([t]) => t !== id));
  save({ ...s, list: s.list.filter((x) => x.id !== id), of, last });
}

// A tab request from outside Herdr (the Raycast scripts): "<tab number> <epoch ms>" in the file
// sidebar-tab/request in the app home. A request older than 15 s, one already done, or a line
// that does not parse gives null.
export function request(text, now, done) {
  const m = /^([1-9]) (\d+)\s*$/.exec(text ?? "");
  if (!m) return null;
  const at = Number(m[2]);
  return at > done && now - at < 15000 ? { n: Number(m[1]), at } : null;
}

// Watch for tab requests. A start of Herdr from the script finds its request at once.
export function startTabRequests(cx) {
  if (checking()) return;
  const dir = `${appHome()}/sidebar-tab`;
  let done = 0;
  const look = async () => {
    const r = request(await readTextFile(`${dir}/request`).catch(() => null), Date.now(), done);
    if (!r) return;
    done = r.at;
    selectTabAt(r.n);
  };
  cx.spawn(async () => {
    await exec("mkdir", ["-p", dir]).catch(() => null);
    for (;;) {
      await look();
      await watchFolder(dir);
    }
  });
}

// The state after one tick. front: the space in front, was: the one at the last tick (undefined at
// the first), made: a space someone just made. A new space goes in the tab that shows. A space
// that comes in front from another tab (a key, the picker, an agent jump) shows its tab.
export function advance(s, front, was, made) {
  let next = s;
  if (made && s.of[made] === undefined) next = { ...next, of: { ...next.of, [made]: next.active } };
  if (front && was !== undefined && front !== was && tabOf(next, front) !== next.active)
    next = { ...next, active: tabOf(next, front), prev: next.active };
  if (front && tabOf(next, front) === next.active && next.last[next.active] !== front)
    next = { ...next, last: { ...next.last, [next.active]: front } };
  return next;
}

// Each tick of the spaces list. A space is "made" when it appears alone, on a machine whose layout
// was loaded, after the first 3 s: a machine that loads or connects brings many at once.
export function followTab(v, sp, now) {
  v.tabSince ??= now;
  v.tabKnown ??= new Set(sp.map((w) => w.id));
  const ids = new Set(sp.map((w) => w.id));
  const fresh = sp.filter((w) => !v.tabKnown.has(w.id));
  const gone = [...v.tabKnown].filter((id) => !ids.has(id));
  fresh.forEach((w) => v.tabKnown.add(w.id));
  gone.forEach((id) => v.tabKnown.delete(id));
  const front = sp.find((w) => w.active)?.id ?? null;
  const was = v.tabFront;
  v.tabFront = front;
  if (!tabsOn()) return;
  const ready = (w) => machines().find((m) => m.name === (w.machine ?? null))?.layout === "ready";
  const made =
    fresh.length === 1 && now - v.tabSince > 3000 && ready(fresh[0]) ? fresh[0].id : null;
  const s = tabs(shared(KEY));
  let next = advance(s, front, was, made);
  // One space closed (not a core that went away): forget its tab.
  if (gone.length === 1 && sp.length && next.of[gone[0]] !== undefined) {
    const { [gone[0]]: _, ...of } = next.of;
    next = { ...next, of };
  }
  if (next !== s) save(next);
}

// Self-check of the tab rules, run by herdr-app check.
export function selfCheck() {
  const ok = (cond, what) => {
    if (!cond) throw new Error("compact-spaces tabs self-check: " + what);
  };
  const s = tabs({ list: START, of: { b: "t2" }, active: "t1" });
  ok(tabOf(s, "a") === "t1" && tabOf(s, "b") === "t2", "no tab is the first tab");
  ok(tabOf(tabs({ list: START, of: { b: "gone" } }), "b") === "t1", "a deleted tab");
  ok(tabs({ list: [], active: "x" }).active === "t1", "an empty list starts again");
  ok(advance(s, "c", "a", "c").of.c === "t1", "a new space goes in the shown tab");
  ok(
    advance({ ...s, active: "t2" }, "c", "b", "c").of.c === "t2",
    "also when that is not the first",
  );
  ok(advance(s, "b", "a", null).active === "t2", "a space from another tab shows its tab");
  ok(advance(s, "b", undefined, null).active === "t1", "not at the first tick");
  ok(advance(s, "b", "b", null).active === "t1", "a tab click with the front space elsewhere");
  ok(advance(s, "a", "b", null).last.t1 === "a", "the space in front of a tab");
  const same = advance({ ...s, last: { t1: "a" } }, "a", "a", null);
  ok(same.last.t1 === "a" && same.active === "t1" && same.of === s.of, "nothing to change");
  ok(
    advance(s, "b", "a", null).prev === "t1",
    "a tab that follows the front space keeps the one before",
  );
  const three = tabs({ list: [...START, { id: "t3", name: "Lab" }], active: "t3" });
  ok(stepId(three, 1) === "t1", "next from the last wraps to the first");
  ok(stepId(three, -1) === "t2", "prev goes left");
  ok(stepId({ ...three, active: "t1" }, -1) === "t3", "prev from the first wraps to the last");
  ok(stepId(tabs({ list: [START[0]] }), 1) === "t1", "one tab");
  ok(toggleId({ ...three, prev: "t1" }) === "t1", "toggle goes back to the tab before");
  ok(toggleId(three) === "t1", "toggle with no tab before goes to the next");
  ok(toggleId({ ...three, prev: "gone" }) === "t1", "toggle after the tab before was deleted");
  const order = (x) => x.list.map((y) => y.id).join(" ");
  ok(order(moved(three, "t1", "t3", [])) === "t2 t3 t1", "a tab moved right takes that place");
  ok(order(moved(three, "t3", "t1", [])) === "t3 t1 t2", "a tab moved left takes that place");
  ok(moved(three, "t1", "t1", []) === three, "a tab moved onto itself");
  ok(moved(three, "t1", "gone", []) === three, "a tab moved onto a deleted tab");
  const first = moved({ ...three, of: { b: "t2" } }, "t3", "t1", ["a", "b"]);
  ok(tabOf(first, "a") === "t1" && tabOf(first, "b") === "t2", "a new first tab takes no space");
  const rows = [{ id: "a" }, { id: "a1", tree: true }, { id: "a2", tree: true }, { id: "b" }];
  ok(withTrees(rows, "a").join(" ") === "a a1 a2", "a checkout takes its worktrees");
  ok(withTrees(rows, "a1").join(" ") === "a1", "a worktree row moves alone");
  ok(
    withTrees(rows, "b").join(" ") === "b" && withTrees(rows, "x").join(" ") === "x",
    "no worktree",
  );
  ok(request("2 1000\n", 5000, 0)?.n === 2, "a request");
  ok(request("2 1000", 20000, 0) === null, "an old request");
  ok(request("2 1000", 5000, 1000) === null, "a request already done");
  ok(request("0 1000", 5000, 0) === null && request(null, 5000, 0) === null, "no request");
}
