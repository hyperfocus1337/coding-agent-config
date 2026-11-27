// Focus Last, as in cmux: alt-` goes back to the space shown before this one, cmd-alt-` to the
// tab shown before this one (in any space). A kept, frameless window copy (props.tracker) records
// what you leave; a copy opened with mod.open only starts that window and closes itself.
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

export default class FocusLast extends View {
  init(_p, cx) {
    const p = props() ?? {};
    if (!p.tracker) {
      if (checking()) return;
      openOverlay({
        mod: "focus-last",
        props: { tracker: true },
        kind: "window",
        key: "focus-last",
        keep: true,
        frame: "none",
        at: { x: 0, y: 0 },
      });
      closeOverlay(p.overlay);
      return;
    }
    // shortcut: history lives in memory and starts empty after a restart or layout switch; persist
    // it in shared() if that loses a jump you need.
    const f = focused();
    this.history = { space: [], tab: [] };
    this.current = { space: f?.space ?? null, tab: f?.tab ?? null };
    // A hidden window is not rendered on every focus change, so poll focus instead.
    cx.timer.every(300, () => this.track());
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        if (c.endsWith("back")) this.back("space");
        else if (c.endsWith("tab")) this.back("tab");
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
      if (was)
        this.history[kind] = [...this.history[kind].filter((id) => id !== was), was].slice(-20);
      this.current[kind] = now;
    }
  }

  back(kind) {
    this.track();
    const all = spaces();
    const live = new Set(
      kind === "space" ? all.map((s) => s.id) : all.flatMap((s) => s.tabs.map((t) => t.id)),
    );
    const list = this.history[kind];
    for (let i = list.length - 1; i >= 0; i--) {
      const id = list[i];
      if (id !== this.current[kind] && live.has(id)) return run(kind + ".select", { id });
    }
  }

  render() {
    return div();
  }
}
