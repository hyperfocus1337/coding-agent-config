// Focus Last, as in cmux: alt-` goes back to the space shown before this one, cmd-alt-` or cmd-`
// to the tab shown before this one (in any space). A kept, frameless window copy (props.tracker)
// records what you leave; a copy opened with mod.open only starts that window and closes itself.
import { View, div } from "gpui-kit";
import {
  focused,
  spaces,
  run,
  props,
  openOverlay,
  closeOverlay,
  nextCommand,
  checking,
} from "herdr";

const KEEP = 20;

// The id list with id moved to its end, at most KEEP ids.
function remember(list, id) {
  return [...list.filter((x) => x !== id), id].slice(-KEEP);
}

// The last id in list that is not current and still exists, or undefined.
function pick(list, current, live) {
  return list.findLast((id) => id !== current && live.has(id));
}

// Self-check of the history rules, run by herdr-app check.
function selfCheck() {
  const ok = (cond, what) => {
    if (!cond) throw new Error("focus-last self-check: " + what);
  };
  let h = [];
  for (const id of ["a", "b", "a", "c"]) h = remember(h, id);
  ok(h.join() === "b,a,c", "remember moves a repeated id to the end");
  ok(remember([...Array(25).keys()].map(String), "x").length === KEEP, "remember keeps KEEP ids");
  ok(pick(h, "c", new Set(["a", "b", "c"])) === "a", "pick skips the current id");
  ok(pick(h, "c", new Set(["b", "c"])) === "b", "pick skips a closed id");
  ok(pick(["a"], "a", new Set(["a"])) === undefined, "pick finds nothing");
}

export default class FocusLast extends View {
  init(_p, cx) {
    const p = props() ?? {};
    if (!p.tracker) {
      if (checking()) return selfCheck();
      openOverlay({
        mod: "focus-last",
        props: { tracker: true },
        kind: "window",
        key: "focus-last",
        keep: true,
        frame: "none",
        at: { x: 0, y: 0 },
      });
      if (p.overlay) closeOverlay(p.overlay);
      return;
    }
    // shortcut: history lives in memory and starts empty after a restart or layout switch; persist
    // it in shared() if that loses a jump you need.
    const f = focused();
    this.history = { space: [], tab: [] };
    this.current = { space: f?.space ?? null, tab: f?.tab ?? null };
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        if (c === "back") this.back("space");
        else if (c === "tab") this.back("tab");
        cx.notify();
      }
    });
  }

  track() {
    const f = focused();
    for (const kind of ["space", "tab"]) {
      const now = f?.[kind];
      const was = this.current[kind];
      if (!now || now === was) continue;
      if (was) this.history[kind] = remember(this.history[kind], was);
      this.current[kind] = now;
    }
  }

  back(kind) {
    this.track();
    const all = spaces();
    const live = new Set(
      kind === "space" ? all.map((s) => s.id) : all.flatMap((s) => s.tabs.map((t) => t.id)),
    );
    const id = pick(this.history[kind], this.current[kind], live);
    if (id) run(kind + ".select", { id });
  }

  // Herdr renders every mod when spaces() changes, also on each space or tab switch.
  render() {
    spaces();
    if (this.current) this.track();
    return div();
  }
}
