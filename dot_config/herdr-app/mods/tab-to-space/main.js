// Tab to space: moves a tab into another space of this computer. The terminals stay the same, so
// each program runs on and its scrollback goes with it. Herdr has no command for this, and a drag
// of a tab stays inside its space.
// The choose command (palette: Move tab to space…) opens a dialog for the shown tab, and the row
// Move to space… in the tab menu of compact-menu opens it for the clicked tab (props.tab). The
// dialog lists the other spaces. A choice puts { tab, space } in shared("tab-to-space.move") and
// runs the move command: a mod command takes no arguments, and the dialog closes before the move
// ends.
// terminal.park takes each pane away while its program runs on. New herdr.space and herdr.tab
// labels (hc label) then give the terminal a pane again, in a new tab of the other space, and the
// shown space stays. A kept, frameless window copy (props.listener) takes the commands; a copy
// opened with mod.open only starts that window and closes itself.
import { View, div } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, ScrollHandle } from "gpui-base";
import {
  panes,
  spaces,
  focused,
  run,
  hc,
  notify,
  props,
  shared,
  setShared,
  openOverlay,
  closeOverlay,
  nextCommand,
  checking,
  theme,
} from "herdr";
import { tabs, tabOf, tabsOn } from "./tabs.js";

// park and the labels finish in the background, so each step waits until panes() shows its result.
const STEP_MS = 50;
const WAIT_MS = 5000;
// The move that the dialog asks for: { tab, space }.
const MOVE = "tab-to-space.move";
const TITLE = "Tab to space";
// The width of the dialog. compact-menu opens the dialog with the same width.
const WIDTH = 460;
// The most that the list of spaces takes: 10 rows.
const LIST_MAX = 320;

// The panes of a tab, in pane order. Undefined for a tab with a mod pane, which has no terminal
// to label, and for a tab that is not there.
function movable(list, tab) {
  const inTab = list.filter((p) => p.tab === tab);
  return inTab.length && inTab.every((p) => p.terminal) ? inTab : undefined;
}

// The spaces that can take a tab: the other spaces of this computer, for a tab of this computer.
// shortcut: a space on another machine neither gives nor takes a tab, because the labels there use
// ids without the machine prefix; add that when a tab of another machine must move.
function targets(all, tab) {
  const from = all.find((s) => s.tabs.some((t) => t.id === tab));
  return from && !from.machine ? all.filter((s) => s !== from && !s.machine) : [];
}

// The pane that shows a terminal, or undefined while it has none.
function paneOf(list, terminal) {
  return list.find((x) => x.terminal === terminal);
}

// An id for the new tab, in the form of Herdr: "tb" and 32 hex digits. Herdr makes a tab for an
// id that it does not know.
function newTabId() {
  const digit = () => Math.floor(Math.random() * 16).toString(16);
  return "tb" + Array.from({ length: 32 }, digit).join("");
}

// The rows of the dialog: each space of list as { w, where }, the spaces of the shown sidebar tab
// first, cut down by the filter. where is the name of the sidebar tab of the space.
// tabOfSpace(w) gives the sidebar tab { id, name } of a space, shown the id of the shown one; with
// the sidebar tabs off, tabOfSpace gives null and shown is null.
function listRows(list, filter, tabOfSpace, shown) {
  const f = filter.trim().toLowerCase();
  const rows = list
    .map((w) => {
      const tab = tabOfSpace(w);
      return { w, first: (tab?.id ?? null) === shown, where: tab?.name ?? "" };
    })
    .filter((r) => !f || (r.w.name + " " + r.where).toLowerCase().includes(f));
  return [...rows.filter((r) => r.first), ...rows.filter((r) => !r.first)];
}

// Waits until read() gives a value and returns it, or undefined after WAIT_MS.
async function until(cx, read) {
  for (let waited = 0; waited < WAIT_MS; waited += STEP_MS) {
    const value = read();
    if (value) return value;
    await cx.sleep(STEP_MS);
  }
  return undefined;
}

// Opens the dialog for a tab, or tells why the tab cannot move.
function choose(tab) {
  const warn = (body) => notify({ title: TITLE, body, level: "warning" });
  if (!movable(panes(), tab)) return warn("A tab that shows a mod cannot move to another space.");
  if (!targets(spaces(), tab).length) return warn("This computer has no other space for the tab.");
  return openOverlay({ mod: "tab-to-space", kind: "dialog", width: WIDTH, props: { tab } });
}

// Self-check of the rules that pick the panes, the spaces and the rows, run by herdr-app check.
function selfCheck() {
  const ok = (cond, what) => {
    if (!cond) throw new Error("tab-to-space self-check: " + what);
  };
  const pane = (p, tab, terminal) => ({ pane: p, tab, terminal });
  const list = [pane("p1", "t1", "a"), pane("p2", "t1", "b"), pane("p3", "t2", null)];
  list.push(pane("p4", "t3", "c"), pane("p5", "t3", null));
  ok(movable(list, "t1")?.length === 2, "a split tab moves with all its panes");
  ok(movable(list, "t1")[0].terminal === "a", "the panes keep their order");
  ok(movable(list, "t2") === undefined, "a mod tab does not move");
  ok(movable(list, "t3") === undefined, "a tab with a terminal and a mod pane does not move");
  ok(movable(list, "gone") === undefined, "a tab that is not there");
  ok(paneOf(list, "b")?.pane === "p2", "the pane of a terminal");
  ok(paneOf(list, "x") === undefined, "a terminal with no pane");
  const space = (id, tabIds, machine = null) => ({
    id,
    name: id,
    machine,
    tabs: tabIds.map((t) => ({ id: t })),
  });
  const all = [space("a", ["t1", "t2"]), space("b", ["t3"]), space("c", ["t4"], "vps")];
  all.push(space("d", ["t5"]));
  const ids = (x) => x.map((s) => s.id).join(" ");
  ok(ids(targets(all, "t1")) === "b d", "the other spaces of this computer");
  ok(ids(targets(all, "t4")) === "", "a tab of another machine does not move");
  ok(ids(targets(all, "gone")) === "", "a tab in no space");
  ok(/^tb[0-9a-f]{32}$/.test(newTabId()), "the form of a tab id");
  ok(newTabId() !== newTabId(), "a new id each time");
  const side = { b: { id: "s1", name: "Apps" }, d: { id: "s2", name: "Work" } };
  const rows = (filter, shown = "s2") =>
    listRows(targets(all, "t1"), filter, (w) => side[w.id], shown);
  const names = (x) => x.map((r) => r.w.id).join(" ");
  ok(names(rows("")) === "d b", "the spaces of the shown sidebar tab first");
  ok(names(rows("", "s1")) === "b d", "the order of Herdr in the shown sidebar tab");
  ok(rows("")[0].where === "Work", "the name of the sidebar tab");
  ok(names(rows(" APPS ")) === "b", "a filter on the name of the sidebar tab");
  ok(names(rows("d")) === "d", "a filter on the name of the space");
  ok(names(rows("nothing")) === "", "a filter with no match");
  const off = listRows(targets(all, "t1"), "", () => null, null);
  ok(names(off) === "b d" && off[0].where === "", "the sidebar tabs off");
}

export default class TabToSpace extends View {
  init(_p, cx) {
    const p = props() ?? {};
    if (p.listener) return this.listen(cx);
    if (checking()) selfCheck();
    // herdr-app check gives no props. It draws the dialog, so that a check loads that view too.
    if (p.tab || checking()) return this.dialog(p.tab, cx);
    openOverlay({
      mod: "tab-to-space",
      props: { listener: true },
      kind: "window",
      key: "tab-to-space",
      keep: true,
      frame: "none",
      at: { x: 0, y: 0 },
    });
    if (p.overlay) closeOverlay(p.overlay);
    return undefined;
  }

  listen(cx) {
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        if (command === "choose") choose(focused()?.tab);
        else if (command === "move") {
          const to = shared(MOVE);
          setShared(MOVE, null);
          if (to) await this.move(cx, to.tab, to.space);
        }
        cx.notify();
      }
    });
  }

  // Moves the tab into the space, as a new tab at the end of its tab bar. The shown space and
  // tab stay; when the shown tab moves, Herdr shows the tab beside it.
  async move(cx, tabId, spaceId) {
    const all = spaces();
    const tab = all.flatMap((s) => s.tabs).find((t) => t.id === tabId);
    const to = targets(all, tabId).find((s) => s.id === spaceId);
    const from = movable(panes(), tabId);
    if (!tab || !to || !from) return;
    const id = newTabId();
    for (const p of from) run("terminal.park", { terminal: p.terminal });
    // Herdr reports a park that failed in a toast, and that pane stays in its tab.
    // shortcut: a park that takes longer than WAIT_MS leaves its terminal with no pane and no
    // toast, raise WAIT_MS when a machine is that slow.
    await until(cx, () => !from.some((p) => paneOf(panes(), p.terminal)));
    const parked = from.filter((p) => !paneOf(panes(), p.terminal));
    // One at a time, so that the panes keep their order in the new tab.
    const moved = [];
    for (const p of parked) {
      const pane = await this.adopt(cx, p.terminal, to.id, id);
      if (pane) moved.push({ pane, name: p.name });
    }
    if (!moved.length) return;
    // The new tab has its number as its name, and the new panes have no name.
    if (tab.named) run("tab.rename", { id, name: tab.name });
    for (const m of moved) if (m.name) run("pane.rename", { pane: m.pane.pane, name: m.name });
    notify({
      title: TITLE,
      body:
        (tab.named ? tab.name : "Tab " + tab.name) + " is in " + to.name + ". Click to go there.",
      level: "success",
      action: { name: "tab.select", args: { id } },
    });
  }

  // Gives a parked terminal a pane in the tab of the space: Herdr shows a terminal that has these
  // labels, and makes the tab when it is not there. Returns the pane, or undefined.
  async adopt(cx, terminal, space, tab) {
    const labels = ["herdr.space=" + space, "herdr.tab=" + tab];
    const r = await hc(["label", terminal, ...labels]).catch(() => null);
    const pane = r?.code === 0 ? await until(cx, () => paneOf(panes(), terminal)) : undefined;
    // The program still runs, with no pane to show it. A click on the toast gives it a tab.
    if (!pane)
      notify({
        title: TITLE,
        body: terminal + " runs with no tab. Click to give it one.",
        level: "error",
        action: { name: "terminal.keep", args: { terminal, place: "tab" } },
      });
    return pane;
  }

  dialog(tab, cx) {
    this.tab = tab;
    this.at = 0;
    this.scroll = ScrollHandle.new();
    this.handle = cx.focus_handle();
    this.input = InputState.new({ placeholder: "Move to space…" });
    this.input.on("change", (_e, cx) => {
      this.at = 0;
      this.scroll.scroll_to_item(0);
      cx.notify();
    });
    this.input.on("submit", () => this.pick(this.rows()[this.at]));
    this.input.focus();
    if (!checking()) cx.timer.after(300, () => this.input.focus());
  }

  rows() {
    const st = tabsOn() ? tabs() : null;
    const tabOfSpace = (w) => (st ? st.list.find((x) => x.id === tabOf(st, w.id)) : null);
    return listRows(
      targets(spaces(), this.tab),
      this.input.value(),
      tabOfSpace,
      st?.active ?? null,
    );
  }

  pick(r) {
    if (!r) return;
    closeOverlay(props().overlay);
    setShared(MOVE, { tab: this.tab, space: r.w.id });
    run("tab-to-space.move");
  }

  render() {
    if (!this.input) return div();
    const t = theme();
    const rows = this.rows();
    this.at = Math.max(0, Math.min(this.at, rows.length - 1));
    const from = spaces().find((s) => s.tabs.some((x) => x.id === this.tab));
    const tab = from?.tabs.find((x) => x.id === this.tab);
    const row = (r, i) =>
      h_flex()
        .id("ts-" + r.w.id)
        .h(32)
        .px(10)
        .gap(10)
        .flex_none()
        .items_center()
        .rounded(7)
        .cursor_pointer()
        .when(i === this.at, (el) => el.bg(t.hover))
        .hover((s) => s.bg(t.hover))
        .on_click(() => this.pick(r))
        .child(div().flex_1().truncate().child(r.w.name))
        .child(div().flex_none().text_size(11).text_color(t.dim).child(r.where));
    return v_flex()
      .id("tab-to-space")
      .track_focus(this.handle)
      .w_full()
      .p(18)
      .gap(10)
      .bg(t.popover)
      .text_size(13)
      .text_color(t.foreground)
      .on_key_down((e, cx) => {
        if (e.key === "escape") closeOverlay(props().overlay);
        else if (e.key === "down" && rows.length) this.at = (this.at + 1) % rows.length;
        else if (e.key === "up" && rows.length) this.at = (this.at + rows.length - 1) % rows.length;
        else return;
        this.scroll.scroll_to_item(this.at);
        cx.stop_propagation();
        cx.notify();
      })
      .child(
        h_flex()
          .gap(10)
          .items_center()
          .child(div().flex_1().text_size(15).font_semibold().child("Move tab to space"))
          .when(Boolean(tab), (el) =>
            el.child(
              div()
                .max_w(220)
                .truncate()
                .text_size(11)
                .text_color(t.dim)
                .child(from.name + " / " + tab.name),
            ),
          ),
      )
      .child(
        h_flex()
          .h(36)
          .flex_none()
          .px(10)
          .items_center()
          .rounded(9)
          .border_1()
          .border_color(t.accent)
          .bg(t.background)
          .child(Input.new(this.input).flex_1().h_full().text_size(12.8).text_color(t.foreground)),
      )
      .child(
        v_flex()
          .id("ts-list")
          .max_h(LIST_MAX)
          .overflow_y_scrollbar()
          .track_scroll(this.scroll)
          .children(rows.map(row))
          .when(!rows.length, (el) =>
            el.child(div().px(10).py(8).text_color(t.dim).child("No space matches.")),
          ),
      );
  }
}
