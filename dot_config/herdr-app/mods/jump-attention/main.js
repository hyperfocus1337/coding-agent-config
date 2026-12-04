// Jump to Unread, as cmux jumpToUnread: the next command (key in keys.json) focuses the agent that
// needs you and changed most recently. Again cycles to the next one, by recency; prev cycles the
// other way and starts at the agent that has waited longest. A kept, frameless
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

// The address of the agent to focus: step 1 gives the newest that needs you, or the one after current
// in that order; step -1 gives the oldest, or the one before current. Wraps. Undefined when no other
// agent needs you.
function pick(list, current, step) {
  const ids = list
    .filter((a) => WANTED.has(a.status))
    .sort((a, b) => b.seq - a.seq)
    .map((a) => a.address);
  const i = ids.indexOf(current);
  const next =
    ids[i === -1 ? (step > 0 ? 0 : ids.length - 1) : (i + step + ids.length) % ids.length];
  return next === current ? undefined : next;
}

// The agent in the focused pane, or null. focused().agent keeps the last agent you looked at while
// a terminal that is not an agent (such as Emacs) has focus, so it cannot tell where you are.
function currentAgent(list, f) {
  return list.find((a) => a.pane === f?.pane)?.address ?? null;
}

// Self-check of the pick rules, run by herdr-app check.
function selfCheck() {
  const ok = (cond, what) => {
    if (!cond) throw new Error("jump-attention self-check: " + what);
  };
  const a = (address, status, seq) => ({ address, status, seq });
  const list = [a("w", "working", 9), a("b", "blocked", 2), a("d", "done", 5), a("i", "idle", 8)];
  ok(pick(list, "w", 1) === "d", "the newest that needs you");
  ok(pick(list, "d", 1) === "b", "from one that needs you, the next by recency");
  ok(pick(list, "b", 1) === "d", "wraps to the newest");
  ok(pick(list, null, 1) === "d", "no focused agent");
  ok(pick(list, "w", -1) === "b", "prev: the oldest that needs you");
  ok(pick(list, "b", -1) === "d", "prev: from one that needs you, the one before");
  ok(pick(list, "d", -1) === "b", "prev: wraps to the oldest");
  ok(pick([a("b", "blocked", 1)], "b", -1) === undefined, "prev: only the focused one needs you");
  ok(pick([a("b", "blocked", 1)], "b", 1) === undefined, "only the focused one needs you");
  ok(pick([a("w", "working", 1)], "w", 1) === undefined, "none needs you");
  ok(pick([], null, -1) === undefined, "prev: empty list");
  const panes = [{ address: "b", pane: "p1" }];
  ok(currentAgent(panes, { pane: "p1", agent: "b" }) === "b", "focused pane holds the agent");
  ok(currentAgent(panes, { pane: "p2", agent: "b" }) === null, "focused pane holds no agent");
  ok(currentAgent(panes, null) === null, "nothing focused");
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
        const command = await nextCommand();
        if (command === "next" || command === "prev") {
          const step = command === "next" ? 1 : -1;
          const list = agents();
          const terminal = pick(list, currentAgent(list, focused()), step);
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
