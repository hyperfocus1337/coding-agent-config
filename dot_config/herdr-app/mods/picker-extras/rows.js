// The space rows of the Go to… list, apart from main.js so that main.js stays close to the shipped
// picker. groups: each space as { w, ctxs }, ctxs already cut down by the filter. o.tabs is the
// list of the sidebar tabs ({ id, name }), o.tabAt(w) the place of the tab of space w, o.shownAt
// the place of the shown tab, and o.open the ids of the tabs whose row is open. Each tab with a
// space gets a "tab" row, the shown tab first, and an open one has its spaces under it. In the
// shown tab, the spaces with an agent come first, then the quiet ones (no agent), folded into
// "earlier" while o.fold. With the sidebar tabs off, o.tabs is empty: no tab row, and every space
// is listed as in the shown tab.
export function listRows(groups, o) {
  const shown = groups.filter((p) => p.ctxs.length);
  const out = [];
  const add = (p) => {
    out.push({ kind: "head", w: p.w });
    for (const c of p.ctxs) out.push({ kind: "ctx", ...c });
  };
  const mine = (list) => {
    const busy = list.filter((p) => p.w.status);
    const quiet = list.filter((p) => !p.w.status);
    busy.sort((a, b) => (b.w.status === "blocked") - (a.w.status === "blocked"));
    busy.forEach(add);
    if (!quiet.length) return;
    if (o.fold) out.push({ kind: "earlier", count: quiet.length });
    if (!o.fold || o.showEarlier || o.filtered) quiet.forEach(add);
  };
  if (!o.tabs.length) {
    mine(shown);
    return out;
  }
  const order = [o.shownAt, ...o.tabs.map((_, i) => i).filter((i) => i !== o.shownAt)];
  for (const i of order) {
    const list = shown.filter((p) => o.tabAt(p.w) === i);
    if (!list.length) continue;
    const { id, name } = o.tabs[i];
    const open = o.open.has(id);
    out.push({ kind: "tab", id, name, count: list.length, open, shown: i === o.shownAt });
    if (!open) continue;
    if (i === o.shownAt) mine(list);
    else list.forEach(add);
  }
  return out;
}

// Self-check of the row rules, run by herdr-app check.
export function selfCheck() {
  const ok = (cond, what) => {
    if (!cond) throw new Error("picker-extras rows self-check: " + what);
  };
  const g = (id, tab, status, n = 1) => ({
    w: { id, tab, status },
    ctxs: Array.from({ length: n }, (_, i) => ({ ctx: { id: id + i } })),
  });
  const groups = [g("a", 1, "idle"), g("b", 0, "blocked"), g("c", 1, null), g("d", 2, null)];
  groups.push(g("e", 1, "blocked"), g("f", 1, null, 0));
  const tabs = ["Apps", "Config", "Work"].map((name, i) => ({ id: "t" + i, name }));
  const o = { tabAt: (w) => w.tab, shownAt: 1, tabs, open: new Set(["t1"]), fold: true };
  const name = (r) =>
    r.kind === "head"
      ? r.w.id
      : r.kind === "tab"
        ? r.name + r.count + (r.open ? "+" : "-")
        : r.kind + r.count;
  const show = (opts) =>
    listRows(groups, { ...o, ...opts })
      .filter((r) => r.kind !== "ctx")
      .map(name)
      .join(" ");
  const closed = "Apps1- Work1-";
  ok(
    show() === "Config3+ e a earlier1 " + closed,
    "the shown tab open, blocked first, quiet folded",
  );
  ok(show({ showEarlier: true }) === "Config3+ e a earlier1 c " + closed, "the earlier row opened");
  ok(
    show({ filtered: true }) === "Config3+ e a earlier1 c " + closed,
    "a filter opens earlier, not a tab",
  );
  ok(show({ fold: false }) === "Config3+ e a c " + closed, "the fold switch off");
  ok(
    show({ open: new Set(["t0", "t1", "t2"]) }) === "Config3+ e a earlier1 Apps1+ b Work1+ d",
    "all tabs open, in tab order after the shown one",
  );
  ok(show({ open: new Set(["t2"]) }) === "Config3- Apps1- Work1+ d", "the shown tab closed");
  ok(
    show({ tabs: [...tabs, { id: "t3", name: "Lab" }] }) === "Config3+ e a earlier1 " + closed,
    "a tab with no space has no row",
  );
  ok(show({ tabs: [], tabAt: () => 0, shownAt: 0 }) === "b e a earlier2", "the sidebar tabs off");
}
