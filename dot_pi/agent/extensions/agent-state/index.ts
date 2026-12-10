/** Publish Pi's state for the coding-agent-sandbox launcher, which holds the Mac awake while Pi
 * works and keeps the session id for a reopened Herdr tab. No prompts, tool data, or titles.
 */
import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

// The launcher reads this directory in the container
export const DIRECTORY = "/tmp/agent-state";

export default function agentState(pi: ExtensionAPI) {
  // The launcher marks each session with a UUID. Anything else would name another path.
  const mark = process.env.AGENT_EXEC_ID;
  if (!mark || !/^[0-9A-Fa-f-]+$/.test(mark)) return;
  const base = `${DIRECTORY}/${mark}`;
  let warned = false;
  const warn = (error: unknown) => {
    if (!warned) {
      console.warn(`[agent-state] Cannot publish state: ${String(error)}`);
      warned = true;
    }
  };
  const publish = (kind: "state" | "session", value: string) => {
    try {
      mkdirSync(DIRECTORY, { recursive: true });
      writeFileSync(`${base}.${kind}.tmp`, `${value}\n`, { mode: 0o600 });
      renameSync(`${base}.${kind}.tmp`, `${base}.${kind}`);
    } catch (error) {
      warn(error);
    }
  };
  pi.on("session_start", (event, ctx) => {
    publish("state", "idle");
    // A resumed or forked session has messages, so it can be resumed at once. A new one waits
    // for its first prompt.
    if (event.reason === "resume" || event.reason === "fork") {
      publish("session", ctx.sessionManager.getSessionId());
    }
  });
  pi.on("agent_start", (_event, ctx) => {
    publish("state", "working");
    publish("session", ctx.sessionManager.getSessionId());
  });
  // agent_end is not final: retries and queued work can still follow it.
  pi.on("agent_settled", (_event, ctx) => {
    if (ctx.isIdle()) publish("state", "idle");
  });
  pi.on("session_shutdown", () => {
    try {
      rmSync(`${base}.state`, { force: true });
      rmSync(`${base}.session`, { force: true });
    } catch (error) {
      warn(error);
    }
  });
}
