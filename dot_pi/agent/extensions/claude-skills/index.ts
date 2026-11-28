/** Supply approved project Claude skills to pi's native skill loader. */
import * as fs from "node:fs";
import * as path from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function claudeSkills(pi: ExtensionAPI): void {
  let local: string | undefined;
  pi.events.on("claude-project", (root) => {
    local = typeof root === "string" ? root : undefined;
  });
  pi.on("resources_discover", () => {
    if (!local) return undefined;
    const dir = path.join(local, "skills");
    if (!fs.existsSync(dir)) return undefined;
    // Pi loads <cwd>/.agents/skills itself, so skip copies of those to avoid collision warnings.
    // shortcut: matches folder names, not frontmatter `name`; parse SKILL.md if the two ever differ.
    const agents = path.join(path.dirname(local), ".agents", "skills");
    const names = fs.readdirSync(dir);
    const kept = names.filter((name) => !fs.existsSync(path.join(agents, name)));
    return {
      skillPaths: kept.length === names.length ? [dir] : kept.map((name) => path.join(dir, name)),
    };
  });
}
