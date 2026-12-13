// The space rows of the Go to… list, apart from main.js so that main.js stays close to the shipped
// picker. groups: each space as { w, ctxs }, ctxs already cut down by the filter. o.tabAt(w) is the
// place of the sidebar tab of space w and o.shownAt the place of the shown one; with the sidebar
// tabs off, both are 0. The spaces of the shown tab come first: those with an agent, then the
// quiet ones (no agent), folded into "earlier" while o.fold. The spaces of the other sidebar tabs
// fold into "other tabs", in the order of the tabs.
export function listRows(groups, o) {
  const shown = groups.filter((p) => p.ctxs.length);
  const mine = shown.filter((p) => o.tabAt(p.w) === o.shownAt);
  const other = shown.filter((p) => o.tabAt(p.w) !== o.shownAt);
  const busy = mine.filter((p) => p.w.status);
  const quiet = mine.filter((p) => !p.w.status);
  busy.sort((a, b) => (b.w.status === "blocked") - (a.w.status === "blocked"));
  other.sort((a, b) => o.tabAt(a.w) - o.tabAt(b.w));
  const out = [];
  const add = (p, tab) => {
    out.push({ kind: "head", w: p.w, tab });
    for (const c of p.ctxs) out.push({ kind: "ctx", ...c });
  };
  busy.forEach((p) => add(p));
  if (quiet.length) {
    if (o.fold) out.push({ kind: "earlier", count: quiet.length });
    if (!o.fold || o.showEarlier || o.filtered) quiet.forEach((p) => add(p));
  }
  if (other.length) {
    out.push({ kind: "other", count: other.length });
    if (o.allTabs) other.forEach((p) => add(p, o.names[o.tabAt(p.w)]));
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
  const o = { tabAt: (w) => w.tab, shownAt: 1, names: ["Apps", "Config", "Work"], fold: true };
  const show = (opts) =>
    listRows(groups, { ...o, ...opts })
      .filter((r) => r.kind !== "ctx")
      .map((r) => (r.kind === "head" ? r.w.id + (r.tab ? ":" + r.tab : "") : r.kind + r.count))
      .join(" ");
  ok(show() === "e a earlier1 other2", "the shown tab only, blocked first, quiet folded");
  ok(show({ showEarlier: true }) === "e a earlier1 c other2", "the earlier row opened");
  ok(show({ filtered: true }) === "e a earlier1 c other2", "a filter opens earlier, not other");
  ok(show({ fold: false }) === "e a c other2", "the fold switch off");
  ok(show({ allTabs: true }) === "e a earlier1 other2 b:Apps d:Work", "other tabs in tab order");
  ok(show({ tabAt: () => 0, shownAt: 0 }) === "b e a earlier2", "the sidebar tabs off");
}
