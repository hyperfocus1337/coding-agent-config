/**
 * omp extension: formats the files of the calls of ./pi.ts, through the same
 * code, and of the calls that only omp has. Loaded through `extensions` in the
 * omp config in place of ./pi.ts, because omp resolves a leading @ in its own
 * way. The omp calls, from omp 19.6.1:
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

import type { ExtensionAPI, ToolResultEvent } from "@earendil-works/pi-coding-agent";
import type { Call } from "./core.ts";
import { expandHome, formatResults, toolCalls } from "./pi.ts";

/** omp removes a leading @ only before / and ~/. Another @ is part of the name. */
const toolPath = (path: string) => expandHome(path.replace(/^@(?=\/|~\/)/, ""));

export default function (omp: ExtensionAPI) {
  formatResults(omp, ["bash", "eval"], (event, cwd, since) => [
    ...toolCalls(event, cwd, since, toolPath),
    ...ompCalls(event, cwd, since),
  ]);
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

/** The calls of an omp tool result that the `toolCalls` of ./pi.ts does not give. */
function ompCalls(
  { toolName, input, details }: ToolResultEvent,
  cwd: string,
  since: number | undefined,
): Call[] {
  if (toolName === "eval")
    return typeof input.code === "string" ? [{ command: input.code, since, cwd }] : [];
  if (toolName === "edit")
    return strings(input.paths)
      .filter((path) => path !== input.path)
      .map((path) => ({ filePath: toolPath(path), cwd }));
  const resolves =
    toolName === "resolve"
      ? [details as Resolve | undefined]
      : toolName === "bash"
        ? ((details as Bash | undefined)?.toolCommands ?? [])
            .filter((command) => command.tool === "resolve")
            .map((command) => command.inner)
        : [];
  const filePaths = resolves
    .filter(
      (resolve) =>
        resolve?.action === "apply" &&
        resolve.sourceToolName === "ast_edit" &&
        resolve.sourceResultDetails?.applied === true,
    )
    .flatMap((resolve) => strings(resolve?.sourceResultDetails?.files));
  if (!filePaths.length) return [];
  // The command of a bash call can also commit the files, so the core needs it for the amend hint.
  const command = typeof input.command === "string" ? input.command : undefined;
  return [{ filePaths, command, cwd }];
}
