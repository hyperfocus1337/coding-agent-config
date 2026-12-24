/**
 * Command hook for Claude Code and Codex (Stop): reads the hook payload on
 * stdin and runs the type checkers on the project. Prints a block decision with the errors as the
 * reason, so the stop is blocked and the model gets them. A checker that ran past its time gives
 * a coverage notice: in the reason with the errors, or else as a systemMessage. Prints nothing
 * otherwise, and when `stop_hook_active` is true: the hook already blocked
 * one stop, and a check that still fails must not block every stop after it.
 *
 * Not exit code 2 with the errors on stderr: Claude Code takes that for a missing hook script when
 * the errors hold "No such file or directory", and lets the stop pass.
 *
 * Not a mod in Claude Code: for a Team organization, the built-in
 * cc-plugin-sec-default skips user mods on classic.* events. See docs/internals/implementation.md.
 *
 * Run: node command.ts
 */

import { readFileSync } from "node:fs";
import { check } from "./core.ts";
import { nodeIo, nodeSettings } from "./io.ts";

const payload = JSON.parse(readFileSync(0, "utf8")) as {
  cwd?: unknown;
  stop_hook_active?: unknown;
};
if (payload.stop_hook_active !== true) {
  const cwd = typeof payload.cwd === "string" ? payload.cwd : process.cwd();
  const { errors, notices } = await check(cwd, nodeIo(), nodeSettings());
  const text = notices.join("\n");
  if (errors !== undefined) {
    const reason = errors + (text && text + "\n");
    process.stdout.write(JSON.stringify({ decision: "block", reason }) + "\n");
  } else if (text) process.stdout.write(JSON.stringify({ systemMessage: text }) + "\n");
}
