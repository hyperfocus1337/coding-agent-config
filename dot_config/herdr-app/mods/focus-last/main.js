// Focus Last, as in cmux: alt-` goes back to the space shown before this one in the same sidebar
// tab, cmd-` to the tab shown before this one in the same space, cmd-alt-` to the agent that had
// focus before this one in the same sidebar tab. A kept, frameless window copy (props.tracker)
// records what you leave; a copy opened with mod.open only starts that window and closes itself.
import { View, div } from "gpui-kit";
import {
  focused,
  spaces,
  agents,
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

const KEEP = 20;
// The command of keys.json for each history kind.
const KINDS = { back: "space", tab: "tab", agent: "agent" };

// The id list with id moved to its end, at most KEEP ids.
function remember(list, id) {
  return [...list.filter((x) => x !== id), id].slice(-KEEP);
}

// The last id in list that is not current and still exists, or undefined.
function pick(list, current, live) {
  return list.findLast((id) => id !== current && live.has(id));
}

// The ids of the spaces that show (id) is true for: the spaces of the shown sidebar tab.
function spacesOf(all, show) {
  return all.filter((s) => show(s.id)).map((s) => s.id);
}

// The addresses of the agents in the spaces that show (id) is true for.
function agentsOf(list, show) {
  return list.filter((a) => show(a.space)).map((a) => a.address);
}

// The ids of the tabs of the space with the id space; none when that space is gone.
function tabsOf(all, space) {
  return (all.find((s) => s.id === space)?.tabs ?? []).map((t) => t.id);
}

// The address of the agent in the focused pane, null when that pane holds no agent, undefined when
// no pane has focus. focused().agent keeps the last agent you looked at, so it cannot tell.
function agentAt(list, f) {
  if (!f?.pane) return undefined;
  return list.find((a) => a.pane === f.pane)?.address ?? null;
}

// The [history, current id] of one kind after focus moved to now. undefined: the focus is unknown,
// so nothing changes. null: a pane with no agent, which still records the agent that you left.
function advance(list, was, now) {
  if (now === undefined || now === was) return [list, was];
  return [was ? remember(list, was) : list, now];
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
  const all = [
    { id: "s1", tabs: [{ id: "a" }, { id: "b" }] },
    { id: "s2", tabs: [{ id: "x" }] },
  ];
  ok(pick(["a", "x"], "b", new Set(tabsOf(all, "s1"))) === "a", "tab: skips another space");
  ok(pick(["x"], "b", new Set(tabsOf(all, "s1"))) === undefined, "tab: stays in its space");
  ok(tabsOf(all, "gone").length === 0, "tabsOf: a closed space has no tabs");
  ok(spacesOf(all, (id) => id === "s1").join() === "s1", "spacesOf: the spaces of the shown tab");
  ok(spacesOf(all, () => true).join() === "s1,s2", "spacesOf: every space with the tabs off");
  const team = [
    { address: "t1", space: "s1" },
    { address: "t2", space: "s2" },
  ];
  ok(agentsOf(team, (id) => id === "s1").join() === "t1", "agentsOf: the agents of the shown tab");
  ok(agentsOf(team, () => true).join() === "t1,t2", "agentsOf: every agent with the tabs off");
  ok(
    pick(["t1", "t2"], "t3", new Set(agentsOf(team, (id) => id === "s1"))) === "t1",
    "agent: skips another sidebar tab",
  );
  const list = [{ address: "t1", pane: "p1" }];
  ok(agentAt(list, { pane: "p1", agent: "t9" }) === "t1", "agentAt: the pane holds the agent");
  ok(agentAt(list, { pane: "p2", agent: "t1" }) === null, "agentAt: the pane holds no agent");
  ok(agentAt(list, { pane: null }) === undefined, "agentAt: no pane has focus");
  // Agent a, then b, then an Emacs pane: the key goes to b, then to a, then to b again.
  let s = [[], null];
  for (const now of ["a", "b", null]) s = advance(...s, now);
  const live = new Set(["a", "b"]);
  ok(s[1] === null && pick(...s, live) === "b", "from no agent: the last agent");
  s = advance(...s, "b");
  ok(pick(...s, live) === "a", "from an agent: the agent before it");
  s = advance(...s, "a");
  ok(pick(...s, live) === "b", "two presses go back and forth");
  ok(advance(["a"], "b", undefined).join() === "a,b", "advance: unknown focus changes nothing");
  ok(advance(["a"], "b", "b").join() === "a,b", "advance: same id changes nothing");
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
    this.history = { space: [], tab: [], agent: [] };
    this.current = {
      space: f?.space ?? null,
      tab: f?.tab ?? null,
      agent: agentAt(agents(), f) ?? null,
    };
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        if (KINDS[c]) this.back(KINDS[c]);
        cx.notify();
      }
    });
  }

  track() {
    const f = focused();
    const now = { space: f?.space, tab: f?.tab, agent: agentAt(agents(), f) };
    for (const kind of Object.values(KINDS)) {
      [this.history[kind], this.current[kind]] = advance(
        this.history[kind],
        this.current[kind],
        now[kind],
      );
    }
  }

  back(kind) {
    this.track();
    const all = spaces();
    // alt-` and cmd-alt-` stay in the shown sidebar tab, and cmd-` in the shown space: only the
    // spaces and agents of that tab, or the tabs of that space, count as live. With the sidebar
    // tabs off, every space and agent does. With the layout option last_agent_all_tabs on, every
    // agent does.
    // shortcut: the 20 tabs of the history are of all spaces, so 20 tab switches in other spaces
    // push out the tabs of this one; keep a list for each space if that loses a jump you need.
    const live = new Set(
      kind === "agent"
        ? agentsOf(agents(), layoutOptions().last_agent_all_tabs === true ? () => true : showing())
        : kind === "space"
          ? spacesOf(all, showing())
          : tabsOf(all, this.current.space),
    );
    const id = pick(this.history[kind], this.current[kind], live);
    if (!id) return;
    if (kind === "agent") run("agent.focus", { terminal: id });
    else run(kind + ".select", { id });
  }

  // Herdr renders every mod when spaces() changes, also on each space or tab switch.
  render() {
    spaces();
    if (this.current) this.track();
    return div();
  }
}
