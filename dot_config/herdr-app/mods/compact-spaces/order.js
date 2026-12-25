// The order of the list as it shows, with folders: the keys that step through it or move a space
// in it, the space that comes in front after a close, and the place of a new space. Herdr's own
// space.next, space.move and close go by Herdr's order, which folders do not change. Ideas and
// code from herdr-space-folders (MIT, see README.md).
import { spaces, panes, run, nextCommand } from "herdr";
import { folders, folderOf, localId, save, adopt } from "./folders.js";
import { selectTabAt, selectLastTab, stepTab, toggleTab, shiftTab } from "./tabs.js";

// v.seen, made by foldered() at each render: every space the list draws, in its order, as
// { id, machine, folder, tree, shown }. shown is false in a folded folder.

// The id of the space dir (1 down, -1 up) places from the space active, past the spaces that take
// refuses (by default the hidden ones) and round the ends; from the top when active is not in the
// list. null: no space to go to.
export function step(seen, active, dir, take = (s) => s.shown) {
  const len = seen.length;
  const at = seen.findIndex((s) => s.id === active);
  const from = at >= 0 ? at : dir > 0 ? -1 : len;
  for (let n = 1; n <= len; n++) {
    const s = seen[(((from + dir * n) % len) + len) % len];
    if (take(s) && s.id !== active) return s.id;
  }
  return null;
}

// The id of space n (1 = first) of the list, as it shows: the shown sidebar tab, without the spaces
// of folded folders. null: the list has fewer spaces.
export function nth(seen, n) {
  return seen.filter((s) => s.shown)[n - 1]?.id ?? null;
}

// The id of the last space of the list, by the same rule as nth. null: the list has no spaces.
export function last(seen) {
  return seen.filter((s) => s.shown).at(-1)?.id ?? null;
}

// The space above id in the list, else the one below; hidden spaces do not count.
export function near(seen, id) {
  const list = seen.filter((e) => e.shown || e.id === id);
  const i = list.findIndex((e) => e.id === id);
  return i < 0 ? null : ((list[i - 1] ?? list[i + 1])?.id ?? null);
}

// The space.move index (1 = first) that moves id one place up (by -1) or down (by 1) among the
// spaces next to it in the list: the top-level spaces of its machine and folder. It wraps, as
// tab.move does. order: the ids in Herdr's order. undefined: nothing to move.
export function moveIndex(order, seen, id, by) {
  const me = seen.find((e) => e.id === id);
  if (!me || me.tree) return undefined;
  const group = seen.filter((e) => !e.tree && e.machine === me.machine && e.folder === me.folder);
  const i = group.findIndex((e) => e.id === id);
  if (group.length < 2) return undefined;
  const rest = order.filter((x) => x !== id);
  // The last row of a space's block: its worktrees follow it in the list and in Herdr's order.
  const end = (x) => {
    let k = seen.findIndex((e) => e.id === x);
    while (seen[k + 1]?.tree) k++;
    return seen[k].id;
  };
  const before = (x) => rest.indexOf(x) + 1;
  const after = (x) => rest.indexOf(end(x)) + 2;
  const j = i + by;
  if (j < 0) return after(group[group.length - 1].id);
  if (j >= group.length) return before(group[0].id);
  return by < 0 ? before(group[j].id) : after(group[j].id);
}

// The copy that draws the list, for command(). Module code is shared by the copies of a mod.
let live = null;

// The state of the keys and of follow().
export function startOrder(v) {
  v.seen = [];
  v.known = new Set(spaces().map((s) => s.id));
  v.front = null; // the space in front at the last look: { id, machine, folder, near }
  v.coming = {}; // a new space -> { at, from: v.front then }
  live = v;
}

// The kept, frameless window copy (props.listener) takes the key commands. Herdr sends a mod
// command only to a copy that shows, so the keys then also work while the sidebar is hidden.
export function listen(cx) {
  cx.spawn(async (cx) => {
    for (;;) {
      command(
        String(await nextCommand())
          .split(".")
          .pop(),
      );
      cx.notify();
    }
  });
}

// The key commands (compact-spaces.next, .prev, .space-1 to .space-8, .space-last, .changes-next,
// .changes-prev, .up, .down, .tab-1 to .tab-8, .tab-last, .tab-next, .tab-prev, .tab-toggle,
// .tab-left, .tab-right in keys.json).
function command(c) {
  if (/^tab-[1-8]$/.test(c)) return selectTabAt(Number(c.slice(4)));
  if (c === "tab-last") return selectLastTab();
  if (c === "tab-next" || c === "tab-prev") return stepTab(c === "tab-next" ? 1 : -1);
  if (c === "tab-toggle") return toggleTab();
  if (c === "tab-left" || c === "tab-right") return shiftTab(c === "tab-left" ? -1 : 1);
  const v = live;
  // No list since the start, because the sidebar was hidden then: Herdr's own order.
  if (!v) {
    if (c === "next" || c === "prev") run("space." + c);
    else if (/^space-[1-8]$/.test(c)) run("space.select", { index: Number(c.slice(6)) });
    else if (c === "space-last" && spaces().length) run("space.select", { id: spaces().at(-1).id });
    return;
  }
  v.refresh();
  const sp = spaces();
  const id = sp.find((s) => s.active)?.id;
  if (c === "next" || c === "prev") {
    const to = step(v.seen, id, c === "next" ? 1 : -1);
    if (to) run("space.select", { id: to });
  } else if (/^space-([1-8]|last)$/.test(c)) {
    const to = c === "space-last" ? last(v.seen) : nth(v.seen, Number(c.slice(6)));
    if (to && to !== id) run("space.select", { id: to });
  } else if (c === "changes-next" || c === "changes-prev") {
    // Spaces with changed tracked files, as the row shows them; also in a folded folder.
    const ps = panes();
    const changed = new Set(
      sp
        .filter((s) => v.git[JSON.stringify([s.machine ?? null, v.place(s, ps)])]?.files > 0)
        .map((s) => s.id),
    );
    const to = step(v.seen, id, c === "changes-next" ? 1 : -1, (s) => changed.has(s.id));
    if (to) run("space.select", { id: to });
  } else if (id && (c === "up" || c === "down")) {
    const index = moveIndex(
      sp.map((s) => s.id),
      v.seen,
      id,
      c === "up" ? -1 : 1,
    );
    if (index) run("space.move", { id, index });
  }
}

// Each tick: when the space in front closed, show the one above it in the list; give a space made
// from a folder its folder (adopt); put a space made from the space in front under it (join).
export function follow(v, sp, now) {
  const was = v.front;
  if (was?.id && !sp.some((s) => s.id === was.id)) {
    v.front = null;
    if (was.near && sp.some((s) => s.id === was.near)) run("space.select", { id: was.near });
  }
  join(v, sp, now, adopt(sp, now));
}

// A space made from the one in front (Herdr's new-space keys, the palette) goes right under it: a
// new space that comes in front within 3 s, on the same machine, the only one that appeared then.
// Not one that a + made (made), and not the spaces of a machine that connects.
function join(v, sp, now, made) {
  const fresh = sp.filter((s) => !v.known.has(s.id));
  for (const s of fresh) {
    v.known.add(s.id);
    if (fresh.length === 1 && s.id !== made && v.front) v.coming[s.id] = { at: now, from: v.front };
  }
  for (const [id, c] of Object.entries(v.coming)) if (now - c.at > 3000) delete v.coming[id];
  const front = sp.find((s) => s.active);
  const c = front && v.coming[front.id];
  if (c) {
    delete v.coming[front.id];
    if ((front.machine ?? null) === c.from.machine) settle(sp, front, c.from);
  }
  // A space just made is not where the next one comes from until it shows.
  if (front && !fresh.some((s) => s.id === front.id)) {
    const machine = front.machine ?? null;
    const shown = v.seen.find((e) => e.id === front.id);
    const folder = shown
      ? shown.folder
      : folderOf(front, folders(machine), v.place(front, panes()));
    v.front = { id: front.id, machine, folder, near: near(v.seen, front.id) };
  }
}

// New space s into the folder of the space it came from, and after it in Herdr's order.
function settle(sp, s, from) {
  const f = folders(from.machine);
  if (from.folder && f.of[localId(s)] === undefined && f.list.some((x) => x.id === from.folder)) {
    save(from.machine, { ...f, of: { ...f.of, [localId(s)]: from.folder } });
  }
  const i = sp.findIndex((w) => w.id === from.id);
  const j = sp.findIndex((w) => w.id === s.id);
  if (i >= 0 && j >= 0 && j !== i + 1)
    run("space.move", { id: s.id, index: j > i ? i + 2 : i + 1 });
}

// Self-check of the order rules, run by herdr-app check.
export function selfCheck() {
  const ok = (cond, what) => {
    if (!cond) throw new Error("compact-spaces order self-check: " + what);
  };
  const e = (id, folder = null, extra = {}) => ({
    id,
    machine: null,
    folder,
    tree: false,
    shown: true,
    ...extra,
  });
  const seen = [e("a"), e("b", null, { shown: false }), e("c")];
  ok(step(seen, "a", 1) === "c", "next skips a hidden space");
  ok(step(seen, "c", 1) === "a", "next from the last wraps to the first");
  ok(step(seen, "a", -1) === "c", "prev from the first wraps to the last");
  ok(step(seen, "x", 1) === "a", "next with no space in front goes to the first");
  ok(step([e("a")], "a", 1) === null, "one space");
  const dirty = (s) => s.id !== "a";
  ok(step(seen, "a", 1, dirty) === "b", "a filter takes a hidden space");
  ok(step(seen, "b", 1, (s) => s.id === "b") === null, "only the active space matches");
  ok(step(seen, "a", -1, (s) => s.id === "b") === "b", "prev with a filter");
  ok(nth(seen, 2) === "c", "space 2 skips a hidden space");
  ok(nth(seen, 3) === null, "no space 3");
  ok(last(seen) === "c", "the last space");
  ok(last(seen.slice(0, 2)) === "a", "the last space skips a hidden space");
  ok(last([]) === null, "no last space");
  ok(near(seen, "c") === "a" && near(seen, "a") === "c", "near: above, else below");
  const order = ["a", "b", "b1", "c"];
  const flat = [e("a"), e("b"), e("b1", null, { tree: true }), e("c")];
  ok(moveIndex(order, flat, "a", 1) === 3, "down goes past a space's worktrees");
  ok(moveIndex(order, flat, "c", -1) === 2, "up goes before the space above");
  ok(moveIndex(order, flat, "a", -1) === 4, "up from the first wraps to the end");
  ok(moveIndex(order, flat, "c", 1) === 1, "down from the last wraps to the first");
  ok(moveIndex(order, flat, "b1", 1) === undefined, "a worktree does not move");
  const grouped = [e("a", "f"), e("c", "f"), e("b")];
  ok(moveIndex(["a", "b", "c"], grouped, "a", 1) === 3, "down passes a space in another folder");
  ok(moveIndex(["a", "b", "c"], grouped, "b", 1) === undefined, "alone in its group");
}
