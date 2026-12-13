// Pane to tab: the move command (key in keys.json) takes the focused pane out of its split tab and
// gives it a tab of its own. The terminal stays the same, so the program and its scrollback go
// with it. Herdr has no command for this, and a drag of the pane grip stays inside the tab.
// terminal.park takes the pane away while the program runs on, and terminal.keep gives the
// terminal a new tab. A kept, frameless window copy (props.listener) takes the command; a copy
// opened with mod.open only starts that window and closes itself.
import { View, div } from "gpui-kit";
import {
  panes,
  focused,
  run,
  notify,
  props,
  openOverlay,
  closeOverlay,
  nextCommand,
  checking,
} from "herdr";

// park and keep finish in the background, so each step waits until panes() shows its result.
const STEP_MS = 50;
const WAIT_MS = 5000;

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
        if ((await nextCommand()) === "move") await this.move(cx);
        cx.notify();
      }
    });
  }

  async move(cx) {
    const from = source(panes(), focused());
    if (!from) return;
    const { terminal } = from;
    run("terminal.park", { terminal });
    // Herdr reports a park that failed in a toast, and the pane stays.
    // shortcut: a park that takes longer than WAIT_MS leaves the terminal with no pane and no
    // toast, raise WAIT_MS when a machine is that slow.
    if (!(await until(cx, () => !paneOf(panes(), terminal)))) return;
    run("terminal.keep", { terminal, place: "tab" });
    const pane = await until(cx, () => paneOf(panes(), terminal));
    if (!pane) {
      // The program still runs, with no pane to show it. A click on the toast asks for the tab
      // again.
      notify({
        title: "Pane to tab",
        body: `${terminal} runs with no tab. Click to give it one.`,
        level: "error",
        action: { name: "terminal.keep", args: { terminal, place: "tab" } },
      });
      return;
    }
    // keep names the tab after the terminal address. The name of the pane goes on the tab, and
    // "" gives the tab its number back.
    run("tab.rename", { id: pane.tab, name: from.name });
    run("pane.focus", { pane: pane.pane });
  }

  render() {
    return div();
  }
}
