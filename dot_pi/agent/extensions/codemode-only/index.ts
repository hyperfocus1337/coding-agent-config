/** Reuse native codemode. No settings writes, profiles, or toggle command: mode is per invocation. */
import { createCodemodeExtension, type ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function codemodeOnly(pi: ExtensionAPI) {
  pi.registerFlag("codemode-only", {
    description: "Expose only codemode to the model for this invocation",
    type: "boolean",
    default: false,
  });

  pi.on("session_start", () => {
    if (!pi.getFlag("codemode-only")) return;

    createCodemodeExtension({ mode: "only" })({
      ...pi,
      registerTool(tool) {
        pi.registerTool({
          ...tool,
          prepareLoadout(loadout) {
            return {
              ...tool.prepareLoadout!(loadout),
              // Native only mode hides direct tools, but leaves model-only tools declared.
              hiddenDeclarations: loadout.declared
                .filter((entry) => entry.name !== tool.name)
                .map((entry) => entry.name),
            };
          },
        });
      },
    });
    pi.setActiveTools([...pi.getActiveTools(), "codemode"]);
  });
}
