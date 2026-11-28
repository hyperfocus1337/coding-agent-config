// Jump to Unread, as cmux jumpToUnread: the next command (key in keys.json) focuses the agent that
// needs you and changed most recently. Again cycles to the next one, by recency. A kept, frameless
// window copy (props.listener) takes the command; a copy opened with mod.open only starts that
// window and closes itself.
import { View, div } from "gpui-kit";
import {
  agents,
  focused,
  run,
  props,
  openOverlay,
  closeOverlay,
  nextCommand,
  checking,
} from "herdr";

// "done" turns "idle" once you look, so a jump to it takes it off the list.
const WANTED = new Set(["blocked", "done"]);

// The address of the agent to focus: the newest that needs you, or the one after current in that
// order, wrapping. Undefined when no other agent needs you.
function pick(list, current) {
  const ids = list
    .filter((a) => WANTED.has(a.status))
    .sort((a, b) => b.seq - a.seq)
    .map((a) => a.address);
  const next = ids[(ids.indexOf(current) + 1) % ids.length];
  return next === current ? undefined : next;
}

// Self-check of the pick rules, run by herdr-app check.
function selfCheck() {
  const ok = (cond, what) => {
    if (!cond) throw new Error("jump-attention self-check: " + what);
  };
  const a = (address, status, seq) => ({ address, status, seq });
  const list = [a("w", "working", 9), a("b", "blocked", 2), a("d", "done", 5), a("i", "idle", 8)];
  ok(pick(list, "w") === "d", "the newest that needs you");
  ok(pick(list, "d") === "b", "from one that needs you, the next by recency");
  ok(pick(list, "b") === "d", "wraps to the newest");
  ok(pick(list, null) === "d", "no focused agent");
  ok(pick([a("b", "blocked", 1)], "b") === undefined, "only the focused one needs you");
  ok(pick([a("w", "working", 1)], "w") === undefined, "none needs you");
}

export default class JumpAttention extends View {
  init(_p, cx) {
    const p = props() ?? {};
    if (!p.listener) {
      if (checking()) return selfCheck();
      openOverlay({
        mod: "jump-attention",
        props: { listener: true },
        kind: "window",
        key: "jump-attention",
        keep: true,
        frame: "none",
        at: { x: 0, y: 0 },
      });
      if (p.overlay) closeOverlay(p.overlay);
      return;
    }
    cx.spawn(async (cx) => {
      for (;;) {
        if ((await nextCommand()) === "next") {
          const terminal = pick(agents(), focused()?.agent ?? null);
          if (terminal) run("agent.focus", { terminal });
        }
        cx.notify();
      }
    });
  }

  render() {
    return div();
  }
}
