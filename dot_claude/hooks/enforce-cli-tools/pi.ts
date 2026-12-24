/**
 * pi and omp extension: blocks a bash call that runs a banned tool, with the
 * block message as the reason. Loaded through the `extensions` setting of
 * each agent.
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { blockMessage, violation } from "./core.ts";
import { inputs } from "./io.ts";

/** Added to the block message, which names the allow file. */
const UNTRUSTED =
  "\n\npi does not trust this project, so the allow file has no effect. The user can save a trust decision with /trust for the next pi start.";

export default function (pi: ExtensionAPI) {
  pi.on("tool_call", (event, ctx) => {
    if (event.toolName !== "bash") return;
    const { command } = event.input as { command?: unknown };
    if (typeof command !== "string") return;
    try {
      // A project that pi does not trust cannot allow a tool for itself. An
      // agent without the method has no project trust: the allow file counts.
      const trusted = ctx.isProjectTrusted?.() ?? true;
      const { rules, allowed } = inputs(ctx.cwd, trusted);
      const rule = violation(command, rules, allowed);
      if (rule)
        return {
          block: true,
          reason: blockMessage(command, rule, rules, allowed, ctx.cwd) + (trusted ? "" : UNTRUSTED),
        };
    } catch {
      // Fail open: pi blocks the call when a handler throws.
    }
  });
}
