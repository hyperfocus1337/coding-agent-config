/**
 * Command hook for Codex (PostToolUse), for the PostToolUse REPL hook of
 * Claude Code code mode, and for the format-staged-files pre-commit hook:
 * reads the hook payload on stdin and formats the files the call changed.
 * After a REPL block, these are the calls that the mod deferred, see
 * ./deferred.ts. Prints the amend hint as hookSpecificOutput JSON when the
 * call committed a file that a formatter then changed. Exits 0, or 1 for
 * format-staged-files when a formatter passed its limit, so that the commit
 * does not take a file that is written in part.
 *
 * Run: node command.ts
 */

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { format } from "./core.ts";
import { flush } from "./deferred.ts";
import { nodeIo, nodeSettings, stopped } from "./io.ts";

const payload = JSON.parse(readFileSync(0, "utf8")) as {
  cwd?: string;
  hook_event_name?: string;
  session_id?: string;
  agent_id?: string;
  tool_name?: string;
  tool_input?: { file_path?: unknown; file_paths?: unknown; command?: unknown };
};
const text = (value: unknown) => (typeof value === "string" ? value : undefined);
// file_paths is not in an agent payload: format-staged-files sends it.
const texts = (value: unknown) =>
  Array.isArray(value) && value.every((item) => typeof item === "string") ? value : undefined;
const session = text(payload.session_id);
const hint =
  payload.tool_name === "REPL"
    ? session &&
      (await flush(
        nodeIo,
        { home: homedir(), session, agent: text(payload.agent_id) },
        nodeSettings(),
      ))
    : await format(
        {
          filePath: text(payload.tool_input?.file_path),
          filePaths: texts(payload.tool_input?.file_paths),
          command: text(payload.tool_input?.command),
          cwd: payload.cwd || process.cwd(),
        },
        nodeIo,
        nodeSettings(),
      );
if (stopped && payload.tool_input?.file_paths) process.exitCode = 1;
// hookEventName must name the event that fired, or the output is invalid.
if (hint)
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: payload.hook_event_name || "PostToolUse",
        additionalContext: hint,
      },
    }),
  );
