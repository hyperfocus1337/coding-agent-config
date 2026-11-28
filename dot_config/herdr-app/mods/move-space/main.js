// Move Space, as cmux moveWorkspaceUp/Down: the up and down commands (keys in keys.json) move the
// shown space one place up or down, wrapping. space.move takes only an absolute index, so a kept, frameless
// window copy (props.listener) turns the key into that index; a copy opened with mod.open only
// starts that window and closes itself.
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

// The 1-based space.move index for the space id moved by places in ids, wrapping, or undefined.
function target(ids, id, by) {
  const i = ids.indexOf(id);
  if (i < 0 || ids.length < 2) return undefined;
  return ((((i + by) % ids.length) + ids.length) % ids.length) + 1;
}

// Self-check of the index rules, run by herdr-app check.
function selfCheck() {
  const ok = (cond, what) => {
    if (!cond) throw new Error("move-space self-check: " + what);
  };
  const ids = ["a", "b", "c"];
  ok(target(ids, "b", -1) === 1, "up");
  ok(target(ids, "b", 1) === 3, "down");
  ok(target(ids, "a", -1) === 3, "up from the first wraps to the last");
  ok(target(ids, "c", 1) === 1, "down from the last wraps to the first");
  ok(target(ids, "x", 1) === undefined, "unknown space");
  ok(target(["a"], "a", 1) === undefined, "one space");
}

export default class MoveSpace extends View {
  init(_p, cx) {
    const p = props() ?? {};
    if (!p.listener) {
      if (checking()) return selfCheck();
      openOverlay({
        mod: "move-space",
        props: { listener: true },
        kind: "window",
        key: "move-space",
        keep: true,
        frame: "none",
        at: { x: 0, y: 0 },
      });
      if (p.overlay) closeOverlay(p.overlay);
      return;
    }
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        if (c === "up") this.move(-1);
        else if (c === "down") this.move(1);
        cx.notify();
      }
    });
  }

  // shortcut: positions come from the spaces() order, which is the sidebar order with only local
  // spaces; check it when the sidebar groups spaces of other machines.
  move(by) {
    const id = focused()?.space;
    const index =
      id &&
      target(
        spaces().map((s) => s.id),
        id,
        by,
      );
    if (index) run("space.move", { id, index });
  }

  render() {
    return div();
  }
}
