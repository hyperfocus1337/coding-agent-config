import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync } from "node:fs";
import agentState, { DIRECTORY } from "../index.ts";

// Only hexadecimal digits and hyphens pass, as in the launcher's UUID
const mark = `c0de-${process.pid}`;
const original = process.env.AGENT_EXEC_ID;
const handlers = new Map();
const register = () =>
  agentState({
    on(name, handler) {
      handlers.set(name, handler);
    },
  });
const file = (kind: string) => `${DIRECTORY}/${mark}.${kind}`;
const read = (kind: string) => readFileSync(file(kind), "utf8");
const ctx = (idle = true, id = "019a0000-0000-7000-8000-000000000001") => ({
  isIdle: () => idle,
  sessionManager: { getSessionId: () => id },
});
try {
  delete process.env.AGENT_EXEC_ID;
  register();
  assert.equal(handlers.size, 0, "inactive outside the sandbox launcher");
  process.env.AGENT_EXEC_ID = "../../etc/x";
  register();
  assert.equal(handlers.size, 0, "a mark that names another path is refused");
  process.env.AGENT_EXEC_ID = mark;
  register();
  handlers.get("session_start")({ reason: "startup" }, ctx());
  assert.equal(read("state"), "idle\n");
  assert.equal(existsSync(file("session")), false, "a new session waits for its first prompt");
  handlers.get("agent_start")({}, ctx());
  assert.equal(read("state"), "working\n");
  assert.equal(read("session"), "019a0000-0000-7000-8000-000000000001\n");
  assert.equal(handlers.has("agent_end"), false, "low-level completion is not idle");
  handlers.get("agent_settled")({}, ctx(false));
  assert.equal(read("state"), "working\n");
  handlers.get("agent_settled")({}, ctx(true));
  assert.equal(read("state"), "idle\n");
  handlers.get("session_shutdown")();
  assert.equal(existsSync(file("state")), false, "shutdown removes the state");
  assert.equal(existsSync(file("session")), false, "shutdown removes the session");
  handlers.get("session_shutdown")();
  handlers.get("session_start")(
    { reason: "resume" },
    ctx(true, "019a0000-0000-7000-8000-000000000002"),
  );
  assert.equal(
    read("session"),
    "019a0000-0000-7000-8000-000000000002\n",
    "a resumed session is kept at once",
  );
  handlers.get("session_shutdown")();
  console.log("PASS: agent state publication, settlement, session id, and cleanup");
} finally {
  if (original === undefined) delete process.env.AGENT_EXEC_ID;
  else process.env.AGENT_EXEC_ID = original;
  rmSync(file("state"), { force: true });
  rmSync(file("session"), { force: true });
}
