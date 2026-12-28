/** Run with node dot_pi/agent/extensions/session-name/test/check.ts. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import sessionName, { cleanTitle } from "../index.ts";

assert.equal(cleanTitle('\n  "Fix the  login bug"\nextra'), "Fix the login bug");
assert.equal(cleanTitle("x".repeat(80)), "x".repeat(50));
assert.equal(cleanTitle("bad\x07title"), undefined);
assert.equal(cleanTitle("  \n"), undefined);

const handlers = new Map<string, Function>();
let name: string | undefined;
const titles: string[] = [];
let reply: { stopReason: string; text: string } = { stopReason: "stop", text: "Fix the login bug" };
let requests = 0;
let signal: AbortSignal | undefined;
let release = () => {};
let gate: Promise<void> | undefined;
let during = () => {};
const message = (role: string, text: string) => ({
  type: "message",
  message: { role, content: [{ type: "text", text }] },
});
let branch: unknown[] = [message("user", "the login fails"), message("assistant", "fixed it")];
let sessionId = "a";
const ctx = {
  mode: "tui",
  cwd: "/repositories/example",
  ui: { setTitle: (value: string) => titles.push(value) },
  model: {},
  isIdle: () => true,
  sessionManager: { getBranch: () => branch, getSessionId: () => sessionId },
  modelRegistry: {
    streamSimple: (_model: unknown, _context: unknown, options: { signal: AbortSignal }) => ({
      result: async () => {
        requests++;
        signal = options.signal;
        if (gate) await gate;
        during();
        return { stopReason: reply.stopReason, content: [{ type: "text", text: reply.text }] };
      },
    }),
  },
};
sessionName({
  on: (event: string, handler: Function) => handlers.set(event, handler),
  getSessionName: () => name,
  setSessionName: (value: string) => {
    name = value;
    handlers.get("session_info_changed")!({ name }, ctx);
  },
} as any);
const flush = () => new Promise((resolve) => setImmediate(resolve));
const settle = async () => {
  assert.equal(handlers.get("agent_settled")!({}, ctx), undefined, "The handler does not block Pi");
  await flush();
};
const newSession = () => {
  name = undefined;
  handlers.get("session_start")!({}, ctx);
};

// The handler returns before the request ends, so Pi can run the next prompt.
gate = new Promise((resolve) => (release = resolve));
handlers.get("agent_settled")!({}, ctx);
await flush();
assert.equal(requests, 1);
assert.equal(name, undefined, "The name waits for the request");
await settle();
assert.equal(requests, 1, "A second settle does not start a second request");
release();
gate = undefined;
await flush();
assert.equal(name, "Fix the login bug", "An unnamed session gets a name after its first turn");
await settle();
assert.equal(requests, 1, "A named session sends no request");

newSession();
during = () => (name = "Mine");
await settle();
assert.equal(name, "Mine", "A /name during the request wins");

newSession();
during = () => (sessionId = "b");
await settle();
assert.equal(name, undefined, "A session switch during the request drops the title");
during = () => {};

newSession();
gate = new Promise((resolve) => (release = resolve));
await settle();
handlers.get("session_shutdown")!({}, ctx);
assert.equal(signal?.aborted, true, "Shutdown aborts the request");
release();
gate = undefined;
await flush();
assert.equal(name, undefined, "An aborted request sets no name");

newSession();
let before = requests;
branch = [message("user", "only a question")];
await settle();
branch = [message("user", "q"), message("assistant", "a")];
for (const mode of ["print", "json", "rpc"]) {
  ctx.mode = mode;
  await settle();
}
ctx.mode = "tui";
assert.equal(requests, before, "No request without an answer or outside the terminal UI");

reply = { stopReason: "error", text: "Ignored" };
await settle();
reply = { stopReason: "stop", text: "\x07" };
await settle();
assert.equal(name, undefined, "An error or an unusable reply leaves the session unnamed");
reply = { stopReason: "stop", text: "Third try" };
await settle();
assert.equal(name, "Third try", "A failed attempt retries after the next turn");

newSession();
before = requests;
reply = { stopReason: "error", text: "" };
for (let turn = 0; turn < 5; turn++) await settle();
assert.equal(requests - before, 3, "At most 3 attempts per session");
newSession();
reply = { stopReason: "stop", text: "New session" };
await settle();
assert.equal(name, "New session", "A new session gets new attempts");

// Titles contain only the session name, with the folder as the unnamed fallback.
name = "Example session";
handlers.get("session_info_changed")!({ name }, ctx);
assert.equal(titles.at(-1), name);
name = "Manual name";
handlers.get("session_info_changed")!({ name }, ctx);
assert.equal(titles.at(-1), name);
name = undefined;
handlers.get("session_info_changed")!({ name }, ctx);
assert.equal(titles.at(-1), "example");
name = "Resumed session";
handlers.get("session_start")!({}, ctx);
await new Promise((resolve) => setTimeout(resolve, 10));
assert.equal(titles.at(-1), name, "Startup restores a plain title");
handlers.get("agent_start")!({}, ctx);
assert.equal(titles.at(-1), name);
for (const mode of ["print", "json", "rpc"]) {
  ctx.mode = mode;
  const count = titles.length;
  handlers.get("session_start")!({}, ctx);
  handlers.get("session_info_changed")!({ name }, ctx);
  handlers.get("agent_start")!({}, ctx);
  await settle();
  assert.equal(titles.length, count, "Non-TUI modes do not write terminal titles");
}
ctx.mode = "tui";
const count = titles.length;
handlers.get("session_start")!({}, ctx);
handlers.get("session_shutdown")!({}, ctx);
await new Promise((resolve) => setTimeout(resolve, 10));
assert.equal(titles.length, count, "Shutdown cancels the deferred title update");

// Pi still updates its default title before the extension handles a rename.
const pkg = process.env.PI_PACKAGE;
if (pkg) {
  const source = readFileSync(join(pkg, "dist/modes/interactive/interactive-mode.js"), "utf8");
  assert.match(source, /case "session_info_changed":\s*this\.updateTerminalTitle\(\)/);
  assert.match(source, /setTitle\(`\$\{APP_TITLE\} - \$\{sessionName\} - /);
}
console.log("session-name checks passed");
