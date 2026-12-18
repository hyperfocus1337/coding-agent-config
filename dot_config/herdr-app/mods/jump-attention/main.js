// Jump to Unread, as cmux jumpToUnread: the next command (key in keys.json) focuses the agent that
// needs you and changed most recently. Again cycles to the next one, by recency; prev cycles the
// other way and starts at the agent that has waited longest. With the layout option
// needs_you_all_tabs off, both stay in the shown sidebar tab. The emacs command focuses the first
// Doom Emacs pane of the shown space, as cmux-jump did under cmux. A kept, frameless
// window copy (props.listener) takes the command; a copy opened with mod.open only starts that
// window and closes itself.
import { View, div } from "gpui-kit";
import {
  agents,
  panes,
  spaces,
  focused,
  run,
  props,
  openOverlay,
  closeOverlay,
  nextCommand,
  checking,
  layoutOptions,
} from "herdr";
// A copy of the compact-spaces file, made by chezmoi from the .tmpl file.
import { showing } from "./tabs.js";

// "done" turns "idle" once you look, so a jump to it takes it off the list.
const WANTED = new Set(["blocked", "done"]);

// The address of the agent to focus: step 1 gives the newest that needs you, or the one after current
// in that order; step -1 gives the oldest, or the one before current. Wraps. Undefined when no other
// agent needs you. Only the agents in the spaces that show (id) is true for count.
function pick(list, current, step, show = (_space) => true) {
  const ids = list
    .filter((a) => WANTED.has(a.status) && show(a.space))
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

// Doom's frame title (config.org, Frame title) ends in "Doom Emacs", with " [<daemon>]" after it
// for a named daemon. compact-tabs/label.js reads the same title.
const EMACS = /Doom Emacs(?: \[[^\]]+\])?$/u;

// The first pane of the shown space whose title is a Doom frame, in tab order, or undefined.
function emacsPane(spaceList, paneList) {
  const space = spaceList.find((s) => s.active);
  const order = new Map(space?.tabs.map((t) => [t.id, t.index]) ?? []);
  return paneList
    .filter((p) => order.has(p.tab) && EMACS.test(p.title))
    .sort((a, b) => order.get(a.tab) - order.get(b.tab))[0]?.pane;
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
  const tab = [
    { address: "x", status: "done", seq: 9, space: "s2" },
    { address: "y", status: "blocked", seq: 3, space: "s1" },
    { address: "z", status: "done", seq: 1, space: "s1" },
  ];
  const s1 = (id) => id === "s1";
  ok(pick(tab, "z", 1, s1) === "y", "tab: skips an agent of another sidebar tab");
  ok(pick(tab, "x", 1, s1) === "y", "tab: from another sidebar tab, the newest of the shown one");
  ok(pick(tab.slice(0, 2), "y", 1, s1) === undefined, "tab: no other agent in the shown tab");
  const panes = [{ address: "b", pane: "p1" }];
  ok(currentAgent(panes, { pane: "p1", agent: "b" }) === "b", "focused pane holds the agent");
  ok(currentAgent(panes, { pane: "p2", agent: "b" }) === null, "focused pane holds no agent");
  ok(currentAgent(panes, null) === null, "nothing focused");
  const space = (active, ...tabs) => ({ active, tabs: tabs.map(([id, index]) => ({ id, index })) });
  const shown = [space(false, ["o", 1]), space(true, ["t1", 1], ["t2", 2])];
  const pane = (p, tab, title) => ({ pane: p, tab, title });
  const emacs = [
    pane("other", "o", "a – Doom Emacs"),
    pane("p2", "t2", "b.md – Doom Emacs [test]"),
    pane("p1", "t1", "fish"),
    pane("p3", "t1", "c – Doom Emacs"),
  ];
  ok(emacsPane(shown, emacs) === "p3", "emacs: first Doom pane by tab, in the shown space");
  ok(emacsPane(shown, emacs.slice(0, 3)) === "p2", "emacs: a daemon name after the title");
  ok(emacsPane(shown, [pane("p1", "t1", "Doom Emacs notes")]) === undefined, "emacs: title end");
  ok(emacsPane([], emacs) === undefined, "emacs: no shown space");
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
          // Every sidebar tab, unless the switch Needs-you keys reach all tabs is off.
          const show = layoutOptions().needs_you_all_tabs === false ? showing() : undefined;
          const terminal = pick(list, currentAgent(list, focused()), step, show);
          if (terminal) run("agent.focus", { terminal });
        } else if (command === "emacs") {
          const pane = emacsPane(spaces(), panes());
          if (pane) run("pane.focus", { pane });
        }
        cx.notify();
      }
    });
  }

  render() {
    return div();
  }
}
