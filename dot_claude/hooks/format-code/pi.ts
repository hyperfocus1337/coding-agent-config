/**
 * pi extension: formats the files a write, edit, or bash call changed,
 * and appends the amend hint to the result when the call committed a file
 * that a formatter then changed. Loaded through the `extensions` setting of
 * pi and omp. omp also loads ./omp.ts, which formats the files of the omp
 * calls that this file does not see.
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
  const start = starts(pi, ["bash"]);
  pi.on("tool_result", (event, { cwd }) => {
    const { command, path } = event.input;
    const since = start(event.toolCallId);
    if (event.toolName === "bash" && typeof command === "string")
      return formatCalls([{ command, since, cwd }], event);
    if (["write", "edit"].includes(event.toolName) && typeof path === "string") {
      // pi removes a leading @ from each path, omp only before an absolute one. A path with no file
      // is skipped, so this names both.
      const filePaths = [path, path.replace(/^@/, "")].map((file) => absolute(file, cwd));
      return formatCalls([{ filePaths, cwd }], event);
    }
  });
}

/**
 * Records the time before each call of `tools`. Returns the function that
 * takes the time of a call by its id, once: the sweep of a shell call keeps
 * only the files changed after it. ./omp.ts calls it too.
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

/** A tool path against the session folder, with ~ expanded. */
export const absolute = (file: string, cwd: string) => {
  const path = file.replace(/^~(?=\/)/, homedir);
  return path.startsWith("/") ? path : `${cwd}/${path}`;
};

/**
 * Formats the files of `calls`. Returns the content of the result with the
 * amend hints appended, or undefined when there is no hint. ./omp.ts calls it
 * too.
 */
export async function formatCalls(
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
