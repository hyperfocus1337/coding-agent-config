/**
 * omp extension: formats the files of the omp calls that ./pi.ts does not see,
 * through the same code. Loaded through `extensions` in the omp config,
 * after ./pi.ts. The calls, from omp 19.6.1:
 *
 * - edit: the files in `paths` other than `path`. omp sets both for a
 *   hashline edit of one file, and only `paths` for more than one file
 *   (src/extensibility/tool-event-input.ts).
 * - resolve that applies an `ast_edit` preview: the files that the apply
 *   changed, relative to the session folder (src/tools/resolve.ts,
 *   src/tools/ast-edit.ts). The preview itself changes no file. omp runs
 *   resolve as a command of the bash tool, and as a tool of its own when
 *   bash is off. Before omp 19.1.0 it was a write to `xd://resolve`.
 * - eval: the Python or JavaScript code, as the command of a bash call.
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { Call } from "./core.ts";
import { absolute, formatCalls, starts } from "./pi.ts";

export default function (omp: ExtensionAPI) {
  const start = starts(omp, ["eval"]);
  omp.on("tool_result", (event, ctx) =>
    formatCalls(
      ompCalls(event.toolName, event.input, event.details, ctx.cwd, start(event.toolCallId)),
      event,
    ),
  );
}

/** The details of a resolve call. */
interface Resolve {
  action?: unknown;
  sourceToolName?: unknown;
  sourceResultDetails?: { applied?: unknown; files?: unknown };
}

/** The details of a bash call: the omp tools that it ran as commands. */
interface Bash {
  toolCommands?: { tool?: unknown; inner?: Resolve }[];
}

const strings = (value: unknown) =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

/** The calls of an omp tool result that ./pi.ts does not format. */
function ompCalls(
  tool: string,
  input: Record<string, unknown>,
  details: unknown,
  cwd: string,
  since: number | undefined,
): Call[] {
  const file = (path: string): Call => ({ filePath: absolute(path, cwd), cwd });
  if (tool === "eval")
    return typeof input.code === "string" ? [{ command: input.code, since, cwd }] : [];
  if (tool === "edit")
    return strings(input.paths)
      .filter((path) => path !== input.path)
      .map(file);
  const resolves =
    tool === "resolve"
      ? [details as Resolve | undefined]
      : tool === "bash"
        ? ((details as Bash | undefined)?.toolCommands ?? [])
            .filter((command) => command.tool === "resolve")
            .map((command) => command.inner)
        : [];
  return resolves
    .filter(
      (resolve) =>
        resolve?.action === "apply" &&
        resolve.sourceToolName === "ast_edit" &&
        resolve.sourceResultDetails?.applied === true,
    )
    .flatMap((resolve) => strings(resolve?.sourceResultDetails?.files).map(file));
}
