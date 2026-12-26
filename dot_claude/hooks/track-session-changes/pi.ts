/**
 * pi extension: records the files that a session changes through
 * ./core.ts. Loaded through the `extensions` setting of pi. omp loads
 * ./omp.ts instead, which runs `track` with the omp tools.
 *
 * bash: a git snapshot of the repos before and after the call.
 * edit: the input path and the `firstChangedLine` of the tool details, and
 * the file, read at the call, as the before blob.
 * write: the old file, read at the call, against the file after the result.
 * A result with isError logs only the files that differ from their text at
 * the call: lint-code sets isError on an edit or write that succeeded.
 * /session-changes lists the places in the log, with no model turn.
 * Other tools that write files are not recorded. Advisory: a failure is
 * dropped and never reaches the tool call.
 */

import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import {
  BASH_PATHS,
  beginCall,
  changedLine,
  commandDirs,
  dropCall,
  endCall,
  prune,
  recordFiles,
  resolve,
  type Change,
  type Pending,
  type Where,
} from "./core.ts";
import { nodeIo } from "./io.ts";
import { COMMAND, report } from "./report.ts";

/**
 * A tool path as pi resolves it: with each Unicode space as a space, without a
 * leading @, with ~ expanded, from a file URL, against `cwd` (pi 1.10.0,
 * dist/utils/paths.js, normalizePath).
 */
export const toolPath = (file: string, cwd: string) => {
  const path = file
    .replace(/[\u{A0}\u{2000}-\u{200A}\u{202F}\u{205F}\u{3000}]/gu, " ")
    .replace(/^@/, "")
    .replace(/^~(?=\/|$)/, homedir());
  return resolve(cwd, path.startsWith("file://") ? fileURLToPath(path) : path);
};

/** What differs between pi and omp. ./omp.ts gives the omp side. */
export interface Tools {
  /** The agent name, which names the log directory. */
  agent: string;
  /** True for a call that gets a git snapshot before and after it. */
  snapshots(toolName: string, input: Record<string, unknown>): boolean;
  /** The files that an edit or write input names, read at the call. */
  named(input: Record<string, unknown>): string[];
  /** The changes of a successful edit. */
  edited(details: unknown, input: Record<string, unknown>, cwd: string): Change[];
}

export const piTools: Tools = {
  agent: "pi",
  snapshots: (toolName) => toolName === "bash",
  named: ({ path }) => (typeof path === "string" ? [path] : []),
  edited: (details, { path }, cwd) =>
    typeof path === "string"
      ? [
          {
            status: "M",
            path: toolPath(path, cwd),
            line: (details as { firstChangedLine?: number } | undefined)?.firstChangedLine,
          },
        ]
      : [],
};

/**
 * A started call: its start, and either the snapshots of a bash call or the
 * text before it of each file that an edit or write names.
 */
interface Started {
  start: Date;
  pending?: Pending;
  before: Map<string, string | undefined>;
  /** The files of `before` that are not UTF-8, so the text does not give their bytes. */
  lossy?: Set<string>;
}

/** True when `text`, the decoded file at `path`, does not hold its bytes. */
async function isLossy(path: string, text: string | undefined): Promise<boolean> {
  // A U+FFFD stands for bytes that are not UTF-8, or is in the file itself.
  if (!text?.includes("\u{FFFD}")) return false;
  const bytes = await readFile(path).catch(() => undefined);
  return !bytes?.equals(Buffer.from(text));
}

export default function trackSessionChanges(pi: ExtensionAPI) {
  const drop = track(pi, piTools);
  // A blocked or aborted call gets no tool_result, only this event. Not in `track`: it is not
  // checked that omp sends the tool_result of an aborted call before this event.
  pi.on("tool_execution_end", (event) => drop(event.toolCallId));
}

/**
 * Records the changes of each call, as `tools` reads them. The result removes
 * the snapshots of a call that did not run.
 */
export function track(pi: ExtensionAPI, tools: Tools) {
  const io = nodeIo();
  const started = new Map<string, Started>();
  const guard = async (run: () => Promise<unknown>) => {
    try {
      await run();
    } catch {
      // Advisory: a failure must not block or disturb the tool call.
    }
  };
  const where = (session: string): Where => ({
    home: homedir(),
    agent: tools.agent,
    session,
  });

  pi.on("session_start", () => guard(() => prune(io, homedir())));

  pi.registerCommand(COMMAND.name, {
    description: COMMAND.description,
    handler: async (args, ctx) =>
      ctx.ui.notify(
        await report(io, where(ctx.sessionManager.getSessionId()), ctx.cwd, args),
        "info",
      ),
  });

  pi.on("tool_call", (event, ctx) =>
    guard(async () => {
      const session = where(ctx.sessionManager.getSessionId());
      const start = new Date();
      if (tools.snapshots(event.toolName, event.input)) {
        const command = event.toolName === "bash" ? event.input.command : undefined;
        const dirs = commandDirs(command, ctx.cwd, session.home, process.env[BASH_PATHS]);
        const pending = await beginCall(io, session, ctx.cwd, [], dirs);
        started.set(event.toolCallId, { start, pending, before: new Map() });
        return;
      }
      if (event.toolName !== "edit" && event.toolName !== "write") return;
      const before = new Map<string, string | undefined>();
      const lossy = new Set<string>();
      for (const file of tools.named(event.input)) {
        const full = toolPath(file, ctx.cwd);
        const text = await io.read(full);
        before.set(full, text);
        if (await isLossy(full, text)) lossy.add(full);
      }
      started.set(event.toolCallId, { start, before, lossy });
    }),
  );

  pi.on("tool_result", (event, ctx) =>
    guard(async () => {
      const session = where(ctx.sessionManager.getSessionId());
      const call = started.get(event.toolCallId);
      started.delete(event.toolCallId);
      if (call?.pending) return endCall(io, session, call.pending, event.toolName);
      if (!call) return;
      const end = new Date();
      if (event.toolName === "edit") {
        const changes = tools.edited(event.details, event.input, ctx.cwd).map((change) => ({
          ...change,
          old: call.before.get(change.path),
        }));
        // isError also marks a result that another extension flagged after
        // the change, such as lint-code with lint errors. The disk decides.
        const kept: Change[] = [];
        for (const change of changes)
          if (!event.isError || (await io.read(change.path)) !== change.old) kept.push(change);
        for (const change of kept) if (call.lossy?.has(change.path)) change.old = undefined;
        return recordFiles(io, session, "edit", call.start, end, kept);
      }
      const [file, before] = [...call.before][0] ?? [];
      if (event.toolName === "write" && file) {
        const after = await io.read(file);
        if (after === undefined) return;
        const line = before === undefined ? 1 : changedLine(before, after);
        if (line === undefined) return;
        const status = before === undefined ? "A" : "M";
        await recordFiles(io, session, "write", call.start, end, [
          { status, path: file, line, old: call.lossy?.has(file) ? undefined : before },
        ]);
      }
    }),
  );

  return (id: string) =>
    guard(async () => {
      const call = started.get(id);
      started.delete(id);
      await dropCall(io, call?.pending);
    });
}
