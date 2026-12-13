// Pane to tab: the move command (key in keys.json) takes the focused pane out of its split tab and
// gives it a tab of its own. The join command (key in keys.json) does the reverse: the pane of a
// one-pane tab goes into the tab beside it (see beside), as a split on the right. The pull
// command, which the tab menu of compact-menu runs, puts the tab named in
// shared("pane-to-tab.pull") into the shown tab in the same way. The terminal stays the same, so
// the program and its scrollback go with it.
// Herdr has no command for this, and a drag of the pane grip stays inside the tab.
// terminal.park takes the pane away while the program runs on, and terminal.keep gives the
// terminal a pane again. A kept, frameless window copy (props.listener) takes the commands; a copy
// opened with mod.open only starts that window and closes itself.
import { View, div } from "gpui-kit";
import {
  panes,
  spaces,
  focused,
  run,
  notify,
  props,
  shared,
  setShared,
  openOverlay,
  closeOverlay,
  nextCommand,
  checking,
} from "herdr";

// park and keep finish in the background, so each step waits until panes() shows its result.
const STEP_MS = 50;
const WAIT_MS = 5000;
// The tab of the pull command: a mod command takes no arguments.
const PULL = "pane-to-tab.pull";

// The pane to move: { terminal, name }, or undefined when the focused pane holds no terminal (a
// mod pane) or is the only pane of its tab.
function source(list, f) {
  const p = list.find((x) => x.pane === f?.pane);
  if (!p?.terminal || list.filter((x) => x.tab === p.tab).length < 2) return undefined;
  return { terminal: p.terminal, name: p.name ?? "" };
}

// The pane that shows a terminal, or undefined while it has none.
function paneOf(list, terminal) {
  return list.find((x) => x.terminal === terminal);
}

// The only pane of a tab, or undefined when the tab has more panes or shows a mod.
function lone(list, tab) {
  const inTab = list.filter((x) => x.tab === tab);
  return inTab.length === 1 && inTab[0].terminal ? inTab[0] : undefined;
}

// The tab that a tab joins: the tab on its left in its space, or the tab on its right for the
// first tab. Settled tabs do not count, as for tab.prev. Undefined for the only tab.
function beside(all, tab) {
  const tabs = all.find((s) => s.tabs.some((t) => t.id === tab))?.tabs ?? [];
  const at = tabs.findIndex((t) => t.id === tab);
  const open = (list) => list.filter((t) => !t.settled);
  return (open(tabs.slice(0, at)).at(-1) ?? open(tabs.slice(at + 1))[0])?.id;
}

// The space that holds both tabs, or undefined.
function spaceOf(all, a, b) {
  return all.find((s) => [a, b].every((id) => s.tabs.some((t) => t.id === id)));
}

// Where keep puts a terminal that joins the tab `to`: "right" of the focused pane while the tab
// `shown`, which has the focus, is that tab, else a tab of its own. keep splits the pane that has
// the focus when it runs, and the focus can leave the tab while park runs. The move command gives
// no tab `to`.
function placeFor(to, shown) {
  return to && shown === to ? "right" : "tab";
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

// Self-check of the source rules, run by herdr-app check.
function selfCheck() {
  const ok = (cond, what) => {
    if (!cond) throw new Error("pane-to-tab self-check: " + what);
  };
  const pane = (p, tab, terminal, name = null) => ({ pane: p, tab, terminal, name });
  const list = [
    pane("p1", "t1", "a"),
    pane("p2", "t1", "b", "server"),
    pane("p3", "t1", null),
    pane("p4", "t2", "c"),
  ];
  ok(source(list, { pane: "p1" })?.terminal === "a", "a pane of a split tab");
  ok(source(list, { pane: "p1" })?.name === "", "a pane with no name");
  ok(source(list, { pane: "p2" })?.name === "server", "the name of the pane goes with it");
  ok(source(list, { pane: "p3" }) === undefined, "a mod pane");
  ok(source(list, { pane: "p4" }) === undefined, "the only pane of its tab");
  ok(source(list, { pane: null }) === undefined, "no focused pane");
  ok(source(list, null) === undefined, "nothing focused");
  ok(paneOf(list, "c")?.tab === "t2", "the pane of a terminal");
  ok(paneOf(list, "x") === undefined, "a terminal with no pane");
  ok(lone(list, "t2")?.terminal === "c", "the only pane of a tab");
  ok(lone(list, "t1") === undefined, "a split tab does not join");
  ok(lone([pane("p5", "t3", null)], "t3") === undefined, "a mod tab does not join");
  const tab = (id, settled = false) => ({ id, settled });
  const all = [{ tabs: [tab("t1"), tab("t2", true), tab("t3")] }, { tabs: [tab("t4")] }];
  ok(beside(all, "t3") === "t1", "the tab on the left, past a settled tab");
  ok(beside(all, "t1") === "t3", "the first tab joins the tab on its right, past a settled tab");
  ok(beside(all, "t4") === undefined, "no tab of another space");
  ok(beside(all, undefined) === undefined, "no tab");
  ok(spaceOf(all, "t1", "t3") === all[0], "two tabs of one space");
  ok(spaceOf(all, "t1", "t4") === undefined, "tabs of two spaces");
  ok(placeFor("t1", "t1") === "right", "a join while its tab has the focus");
  ok(placeFor("t1", "t2") === "tab", "a join after the focus left its tab");
  ok(placeFor(undefined, undefined) === "tab", "a move to a new tab");
}

export default class PaneToTab extends View {
  init(_p, cx) {
    const p = props() ?? {};
    if (!p.listener) {
      if (checking()) return selfCheck();
      openOverlay({
        mod: "pane-to-tab",
        props: { listener: true },
        kind: "window",
        key: "pane-to-tab",
        keep: true,
        frame: "none",
        at: { x: 0, y: 0 },
      });
      if (p.overlay) closeOverlay(p.overlay);
      return;
    }
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        const shown = focused()?.tab;
        if (command === "move") await this.move(cx);
        else if (command === "join") await this.join(cx, shown, beside(spaces(), shown));
        else if (command === "pull") {
          const from = shared(PULL);
          setShared(PULL, null);
          await this.join(cx, from, shown);
        }
        cx.notify();
      }
    });
  }

  async move(cx) {
    const from = source(panes(), focused());
    if (!from) return;
    const pane = await this.replace(cx, from.terminal);
    if (!pane) return;
    // keep names the tab after the terminal address. The name of the pane goes on the tab, and
    // "" gives the tab its number back.
    run("tab.rename", { id: pane.tab, name: from.name });
    run("pane.focus", { pane: pane.pane });
  }

  // Puts the only pane of the tab `from` into the tab `to` of the same space, on the right of the
  // pane that has the focus there. The tab `from` goes with its last pane.
  async join(cx, from, to) {
    const all = spaces();
    const p = lone(panes(), from);
    if (!p || from === to || !spaceOf(all, from, to)) return;
    const tab = all.flatMap((s) => s.tabs).find((t) => t.id === from);
    const name = p.name ?? (tab.named ? tab.name : "");
    // keep puts the terminal beside the focused pane, so the tab `to` shows first.
    if (focused()?.tab !== to) run("tab.select", { id: to });
    if (!(await until(cx, () => focused()?.tab === to))) return;
    // The focus can be outside the tab, in a terminal block of the layout. keep fails then.
    const inTab = panes().filter((x) => x.tab === to);
    if (!inTab.some((x) => x.pane === focused()?.pane)) {
      const beside = inTab.find((x) => x.focused) ?? inTab[0];
      if (!beside) return;
      run("pane.focus", { pane: beside.pane });
      if (!(await until(cx, () => focused()?.pane === beside.pane))) return;
    }
    const pane = await this.replace(cx, p.terminal, to);
    if (!pane) return;
    // The focus left the tab `to` while park ran, so the terminal has a tab of its own again. It
    // gets the name of the tab `from`, and the focus stays where it went.
    if (pane.tab !== to) {
      run("tab.rename", { id: pane.tab, name: tab.named ? tab.name : "" });
      return;
    }
    // The name of the pane, else the name that someone gave the tab, goes on the new pane.
    if (name) run("pane.rename", { pane: pane.pane, name });
    run("pane.focus", { pane: pane.pane });
  }

  // Takes the pane of a terminal away and gives the terminal a pane again: in the tab `to`, or
  // in a new tab (see placeFor). Returns the new pane, or undefined when the terminal did not move.
  async replace(cx, terminal, to) {
    run("terminal.park", { terminal });
    // Herdr reports a park that failed in a toast, and the pane stays.
    // shortcut: a park that takes longer than WAIT_MS leaves the terminal with no pane and no
    // toast, raise WAIT_MS when a machine is that slow.
    if (!(await until(cx, () => !paneOf(panes(), terminal)))) return undefined;
    run("terminal.keep", { terminal, place: placeFor(to, focused()?.tab) });
    const pane = await until(cx, () => paneOf(panes(), terminal));
    // The program still runs, with no pane to show it. A click on the toast gives it a tab.
    if (!pane)
      notify({
        title: "Pane to tab",
        body: `${terminal} runs with no tab. Click to give it one.`,
        level: "error",
        action: { name: "terminal.keep", args: { terminal, place: "tab" } },
      });
    return pane;
  }

  render() {
    return div();
  }
}
