// The agent keys (compact-agents.next, .prev, .agent-1 to .agent-8, .agent-last in keys.json): they
// go only to the agents of the shown sidebar tab. Herdr's agent.next, agent.prev and agent.select go
// on to the agents of the other tabs, because setAgentOrder puts each agent with no row after the
// listed ones.

// The agents in key order: the rows of the list (order) that are in the shown tab (shown), then the
// agents of the shown tab with no row, such as a kept sub-agent under its parent.
export function keyOrder(order, shown) {
  const inTab = new Set(shown);
  const rows = order.filter((id) => inTab.has(id));
  const listed = new Set(rows);
  return [...rows, ...shown.filter((id) => !listed.has(id))];
}

// The address that command c goes to in ids: next and prev step from current and wrap, agent-N
// gives agent N. Undefined when ids has no such agent.
export function keyTarget(ids, current, c) {
  if (c.startsWith("agent-")) return ids[Number(c.slice(6)) - 1];
  const step = c === "next" ? 1 : -1;
  const i = ids.indexOf(current);
  return ids[i === -1 ? (step > 0 ? 0 : ids.length - 1) : (i + step + ids.length) % ids.length];
}

// The address that agent-last goes to: the last row of the list (order) that is in the shown tab, not
// an agent with no row, which keyOrder puts after the rows. With no row, the last agent of the tab.
export function lastRow(order, shown) {
  return order.filter((id) => shown.includes(id)).at(-1) ?? shown.at(-1);
}

// Self-check of the key rules, run by herdr-app check.
export function selfCheck() {
  const ok = (cond, what) => {
    if (!cond) throw new Error("compact-agents keys self-check: " + what);
  };
  const ids = keyOrder(["b", "x", "a"], ["a", "b", "c"]);
  ok(ids.join() === "b,a,c", "keyOrder: list order, no other tab, then the agents with no row");
  ok(keyOrder([], ["a", "b"]).join() === "a,b", "keyOrder: no list yet");
  ok(keyTarget(ids, "b", "next") === "a", "next: the agent below");
  ok(keyTarget(ids, "c", "next") === "b", "next: wraps and stays in the tab");
  ok(keyTarget(ids, "b", "prev") === "c", "prev: wraps and stays in the tab");
  ok(keyTarget(ids, "x", "next") === "b", "next: from an agent of another tab, the first");
  ok(keyTarget(ids, null, "prev") === "c", "prev: from no agent, the last");
  ok(keyTarget(ids, "b", "agent-2") === "a", "agent-N: agent N of the tab");
  ok(keyTarget(ids, "b", "agent-4") === undefined, "agent-N: no agent of another tab");
  ok(lastRow(["b", "a", "x"], ["a", "b", "c"]) === "a", "agent-last: the last row of the tab");
  ok(lastRow([], ["a", "b"]) === "b", "agent-last: no list yet");
  ok(lastRow(["x"], []) === undefined, "agent-last: no agent");
  ok(keyTarget([], null, "next") === undefined, "next: no agent");
}
