/** Run with just pi-check. Uses installed Pi without model calls. */
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";

const pkg = process.env.PI_PACKAGE!;
const { loadExtensions } = await import(
  pathToFileURL(path.join(pkg, "dist/core/extensions/loader.js")).href
);
const extensionPath = path.resolve(import.meta.dirname, "../index.ts");
const builtinPath = path.join(pkg, "dist/extensions/codemode/index.js");
const loaded = await loadExtensions([extensionPath, builtinPath], process.cwd());
const { ExtensionRunner } = await import(
  pathToFileURL(path.join(pkg, "dist/core/extensions/runner.js")).href
);
const runner = new ExtensionRunner(loaded.extensions, loaded.runtime, process.cwd());
assert.deepEqual(loaded.errors, []);
const extension = loaded.extensions[0];
assert.equal(extension.flags.get("codemode-only").default, false);
const start = extension.handlers.get("session_start")[0];
await start({}, {});
assert.equal(extension.tools.size, 0, "Normal launches must not override tools");
const builtinTool = loaded.extensions[1].tools.get("codemode").definition;
assert.equal(runner.getToolDefinition("codemode"), builtinTool);

let active = ["read", "bash", "ask_user_question", "tool_search"];
loaded.runtime.getActiveTools = () => active;
loaded.runtime.setActiveTools = (names: string[]) => {
  active = [...new Set(names)];
};
loaded.runtime.getSettings = () => ({});
loaded.runtime.flagValues.set("codemode-only", true);
await start({}, {});
assert.deepEqual(active, ["read", "bash", "ask_user_question", "tool_search", "codemode"]);
const tool = runner.getToolDefinition("codemode");
assert.equal(
  tool,
  extension.tools.get("codemode").definition,
  "The session-start override must win over built-in codemode",
);
assert.notEqual(tool, builtinTool);
assert.equal(tool.exposure, "model-only");
assert.equal(typeof tool.execute, "function", "Keep native codemode execution");

const entry = (name: string) => ({
  name,
  label: name,
  description: `${name} tool`,
  parameters: { type: "object" },
});
const declared = active.map(entry);
const callable = [entry("read"), entry("bash"), entry("mcp__example__lookup")];
const loadout = {
  declared,
  callable,
  registered: [...declared, callable[2]],
  getExposure: (name: string) =>
    name.startsWith("mcp__")
      ? "deferred"
      : ["codemode", "ask_user_question", "tool_search"].includes(name)
        ? "model-only"
        : "direct",
  getNamespace: () => undefined,
  getPromptGuidelines: () => ["Preserve tool safety checks."],
};
const result = tool.prepareLoadout(loadout);
assert.deepEqual(
  declared
    .filter((t: { name: string }) => !result.hiddenDeclarations.includes(t.name))
    .map((t: { name: string }) => t.name),
  ["codemode"],
);
// Since pi 1.9.0 the tools that scripts can call are in a system prompt section, not in the
// codemode description.
loaded.runtime.getAllTools = () =>
  loadout.registered.map((t) => ({
    ...t,
    exposure: loadout.getExposure(t.name),
    promptGuidelines: loadout.getPromptGuidelines(),
    sourceInfo: {},
  }));
loaded.runtime.getPendingNamespaces = () => [];
const event = { systemPromptOptions: { sections: {} as Record<string, string> } };
await extension.handlers.get("before_agent_start")[0](event, {});
const section = event.systemPromptOptions.sections.codemode;
assert.match(section, /### `read`/);
assert.match(section, /### `bash`/);
assert.match(section, /Preserve tool safety checks/);
assert.doesNotMatch(section, /ask_user_question/, "Model-only tools must not become callable");
assert.equal(loadout.callable, callable, "Do not change tool permissions");
await start({}, {});
assert.equal(active.filter((name) => name === "codemode").length, 1);

const fishFile = path.resolve(import.meta.dirname, "../../../../../dot_config/fish/conf.d/pi.fish");
const fish = spawnSync(
  "fish",
  [
    "--no-config",
    "-c",
    `
source "$argv[1]"
function pi
    printf '%s\\n' $argv
end
pi-code --continue 'example prompt'
`,
    "--",
    fishFile,
  ],
  { encoding: "utf8" },
);
assert.ifError(fish.error);
assert.equal(fish.status, 0, fish.stderr);
assert.equal(fish.stdout, "--codemode-only\n--continue\nexample prompt\n");
console.log(
  "codemode-only: opt-in, single declaration, native tools, safety guidelines, and Fish forwarding passed",
);
