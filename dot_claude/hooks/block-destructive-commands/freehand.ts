/**
 * Freehand pre_bash hook: blocks a command that dcg denies. Freehand sends the
 * event as JSON on stdin and blocks the command on a nonzero exit. It gives
 * the model the first 1000 characters of stderr as the reason.
 * Loaded through `hooks.pre_bash` in private_dot_freehand/modify_config.json.
 */

import { readFileSync } from "node:fs";
import { APPROVAL_HINT, FAILURE, verdict } from "./core.ts";
import { nodeIo } from "./io.ts";

/**
 * The parts of a dcg reason that the model needs, in less than 1000
 * characters: the full reason is longer, and its allow-once code comes last.
 */
function short(reason: string): string {
  const why = /^Reason: (.*)$/m.exec(reason)?.[1];
  const rule = /^Rule: (.*)$/m.exec(reason)?.[1];
  const code = /dcg allow-once \d{6}\b/.exec(reason)?.[0];
  return [
    (why ? `Blocked by dcg: ${why}` : reason).slice(0, 300),
    rule && `Rule: ${rule}`,
    code && `User approval: ${code}\n\n${APPROVAL_HINT}`,
  ]
    .filter(Boolean)
    .join("\n");
}

// Every failure exits nonzero, so Freehand blocks the command.
let reason: string | undefined = FAILURE;
try {
  const event = JSON.parse(readFileSync(0, "utf8"));
  if (typeof event.command === "string" && typeof event.cwd === "string") {
    const denial = await verdict(event.command, nodeIo(event.cwd));
    reason = denial && short(denial.reason);
  }
} catch {
  // An event that is not JSON keeps the failure reason.
}
if (reason) {
  console.error(reason);
  process.exit(2);
}
