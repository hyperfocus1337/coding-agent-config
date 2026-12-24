/**
 * Claude Code and Codex Stop: one correction, then report-only verification. Prints a block
 * decision with the errors as the reason, or a systemMessage that asks for no correction.
 *
 * Not exit code 2 with the errors on stderr: Claude Code takes that for a missing hook script when
 * the errors hold "No such file or directory", and lets the stop pass.
 */

import { readFileSync } from "node:fs";
import { report } from "./core.ts";
import { nodeIo, nodeSettings } from "./io.ts";

const payload = JSON.parse(readFileSync(0, "utf8")) as {
  cwd?: string;
  stop_hook_active?: unknown;
};
const final = payload.stop_hook_active === true;
const cwd = payload.cwd || process.cwd();
const { errors, notices } = await report(cwd, nodeIo(cwd), { ...nodeSettings(), verify: final });
if (errors !== undefined && final) notices.push(errors);
const text = notices.join("\n");
if (errors !== undefined && !final) {
  const reason = errors + (text && text + "\n");
  process.stdout.write(JSON.stringify({ decision: "block", reason }) + "\n");
} else if (text) {
  // No block on verification prevents another correction. Both clients display systemMessage.
  process.stdout.write(JSON.stringify({ systemMessage: text }) + "\n");
}
