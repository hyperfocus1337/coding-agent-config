/**
 * pi extension: formats the files a write, edit, or bash call changed,
 * and appends the amend hint to the result when the call committed a file
 * that a formatter then changed. Loaded through the `extensions` setting of
 * pi. omp loads ./omp.ts in its place, which imports the shared code from here.
 */

import { homedir } from "node:os";
import type {
  ExtensionAPI,
  ToolResultEvent,
  ToolResultEventResult,
} from "@earendil-works/pi-coding-agent";
import { format, type Call } from "./core.ts";
import { nodeIo, nodeSettings } from "./io.ts";

export default function (pi: ExtensionAPI) {
  // pi removes a leading @ from each path.
  const toolPath = (path: string) => expandHome(path.replace(/^@/, ""));
  formatResults(pi, ["bash"], (event, cwd, since) => toolCalls(event, cwd, since, toolPath));
}

/**
 * Formats the files of the calls that `callsOf` gives for each tool result.
 * `shells` are the tools whose start time it gets as `since`. ./omp.ts calls
 * it too.
 */
export function formatResults(
  pi: ExtensionAPI,
  shells: string[],
  callsOf: (event: ToolResultEvent, cwd: string, since: number | undefined) => Call[],
) {
  const start = starts(pi, shells);
  pi.on("tool_result", (event, { cwd }) =>
    formatCalls(callsOf(event, cwd, start(event.toolCallId)), event),
  );
}

/** The call of a write, edit, or bash result. `toolPath` resolves a path as the agent does. */
export function toolCalls(
  { toolName, input: { command, path } }: ToolResultEvent,
  cwd: string,
  since: number | undefined,
  toolPath: (path: string) => string,
): Call[] {
  if (toolName === "bash" && typeof command === "string") return [{ command, since, cwd }];
  if (["write", "edit"].includes(toolName) && typeof path === "string")
    return [{ filePath: toolPath(path), cwd }];
  return [];
}

/**
 * Records the time before each call of `tools`. Returns the function that
 * takes the time of a call by its id, once: the sweep of a shell call keeps
 * only the files changed after it.
 */
export function starts(pi: ExtensionAPI, tools: string[]): (id: string) => number | undefined {
  const since = new Map<string, number>();
  pi.on("tool_call", (event) => {
    if (tools.includes(event.toolName)) since.set(event.toolCallId, Date.now());
  });
  // A blocked or aborted call gets no tool_result.
  pi.on("tool_execution_end", (event) => {
    since.delete(event.toolCallId);
  });
  return (id) => {
    const time = since.get(id);
    since.delete(id);
    return time;
  };
}

/** A tool path with ~ expanded. */
export const expandHome = (path: string) => path.replace(/^~(?=\/)/, homedir);

/**
 * Formats the files of `calls`. Returns the content of the result with the
 * amend hints appended, or undefined when there is no hint.
 */
async function formatCalls(
  calls: Call[],
  { content, structuredContent }: Pick<ToolResultEvent, "content" | "structuredContent">,
): Promise<ToolResultEventResult | undefined> {
  try {
    const settings = nodeSettings();
    const hints: string[] = [];
    for (const call of calls) {
      const hint = await format(call, nodeIo, settings);
      if (hint) hints.push(hint);
    }
    if (!hints.length) return;
    return {
      content: [...content, ...hints.map((text) => ({ type: "text" as const, text }))],
      // pi drops the structured result when a handler returns only content.
      structuredContent,
    };
  } catch {
    // Never blocks: a broken format run must not change the result.
  }
}
