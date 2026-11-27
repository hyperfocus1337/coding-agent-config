// Reopen Closed Tab, as in a browser: cmd-shift-t opens the last closed tab again, in its space and
// at its place, with the folder and program of its first pane. A kept, frameless window copy
// (props.tracker) records each tab; a copy opened with mod.open only starts that window and closes
// itself.
import { View, div } from "gpui-kit";
import {
  spaces,
  panes,
  terminals,
  machines,
  run,
  props,
  openOverlay,
  closeOverlay,
  nextCommand,
  checking,
} from "herdr";

const KEEP = 20;

// The tabs of open (id -> tab) that are not in now, except tabs whose machine is not ready: an
// offline or loading machine hides its tabs without closing them.
function closedTabs(open, now, ready) {
  return [...open].filter(([id, t]) => !now.has(id) && ready.has(t.machine)).map(([, t]) => t);
}

// Self-check of the closed-tab rules, run by herdr-app check.
function selfCheck() {
  const ok = (cond, what) => {
    if (!cond) throw new Error("reopen-tab self-check: " + what);
  };
  const a = { machine: null, folder: "/a" };
  const b = { machine: "vps", folder: "/b" };
  const open = new Map([
    ["a", a],
    ["b", b],
  ]);
  const gone = closedTabs(open, new Map([["b", b]]), new Set([null]));
  ok(gone.length === 1 && gone[0] === a, "a closed tab");
  ok(
    closedTabs(open, new Map([["a", a]]), new Set([null])).length === 0,
    "skips a machine not ready",
  );
  ok(closedTabs(open, new Map(open), new Set([null, "vps"])).length === 0, "nothing closed");
}

export default class ReopenTab extends View {
  init(_p, cx) {
    const p = props() ?? {};
    if (!p.tracker) {
      if (checking()) return selfCheck();
      openOverlay({
        mod: "reopen-tab",
        props: { tracker: true },
        kind: "window",
        key: "reopen-tab",
        keep: true,
        frame: "none",
        at: { x: 0, y: 0 },
      });
      if (p.overlay) closeOverlay(p.overlay);
      return;
    }
    // shortcut: closed tabs live in memory and are lost after a restart or layout switch; persist
    // them in shared() if that loses a tab you need.
    this.open = new Map();
    this.closed = [];
    cx.spawn(async (cx) => {
      for (;;) {
        if ((await nextCommand()) === "reopen") this.reopen();
        cx.notify();
      }
    });
  }

  track() {
    const all = spaces();
    const ps = panes();
    const ts = terminals();
    const now = new Map();
    for (const s of all) {
      for (const t of s.tabs) {
        // shortcut: only the first pane comes back; record the whole split tree if you need it.
        const p = ps.find((x) => x.tab === t.id);
        const argv = p?.terminal && ts.find((x) => x.address === p.terminal)?.argv;
        const tab = p?.terminal && {
          space: s.id,
          machine: s.machine,
          index: t.index,
          name: t.named ? t.name : undefined,
          folder: p.cwd ?? undefined,
          argv: argv?.length ? argv : undefined,
        };
        // A tab without a terminal pane yet (or a mod tab) keeps what was known about it.
        const known = tab || this.open.get(t.id);
        if (known) now.set(t.id, known);
      }
    }
    const ready = new Set(
      machines()
        .filter((m) => m.layout === "ready")
        .map((m) => m.name),
    );
    this.closed = [...this.closed, ...closedTabs(this.open, now, ready)].slice(-KEEP);
    this.open = now;
  }

  reopen() {
    this.track();
    const t = this.closed.pop();
    if (!t) return;
    const inSpace = spaces().some((s) => s.id === t.space);
    run("tab.new", {
      name: t.name,
      space: inSpace ? t.space : undefined,
      folder: t.folder,
      argv: t.argv,
    });
    // tab.new adds the tab last and selects it; move it back to its place.
    if (inSpace) run("tab.move", { index: t.index });
  }

  // Herdr renders every mod when spaces(), panes() or terminals() change.
  render() {
    if (this.open) this.track();
    return div();
  }
}
