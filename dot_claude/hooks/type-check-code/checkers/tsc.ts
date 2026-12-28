/** tsc: `tsc --noEmit` on each project with a changed file, for TypeScript. */

import type { Checker, Io } from "../core.ts";
import { join, nearest, projectsOf } from "./nearest.ts";

/**
 * Tells whether a folder holds an installed tsc. Not one in a node_modules with files that git
 * tracks: a clone brings those, so the repository would run its own program at the first stop.
 */
function tscFinder(root: string, io: Io): (folder: string) => Promise<boolean> {
  // One git process for all folders, and only when there is a tsc. A tracked node_modules can also
  // be a link, which has no files below it. icase, because node_modules also opens a tracked
  // Node_modules on macOS. The flag, because GIT_LITERAL_PATHSPECS would turn the patterns off.
  const list = async () => {
    const patterns = [":(icase,glob)**/node_modules", ":(icase,glob)**/node_modules/**"];
    const argv = ["git", "--no-literal-pathspecs", "ls-files", "-z", "--", ...patterns];
    const ran = await io.run(argv, root);
    return ran?.exitCode === 0 ? ran.stdout.toLowerCase().split("\0") : undefined;
  };
  let tracked: ReturnType<typeof list> | undefined;
  return async (folder) => {
    if (!(await io.isProgram(join(root, folder, BIN)))) return false;
    const paths = await (tracked ??= list());
    const modules = join(folder, "node_modules").toLowerCase();
    return !!paths && !paths.some((path) => `${path}/`.startsWith(`${modules}/`));
  };
}

const BIN = "node_modules/.bin/tsc";

/**
 * The git config key that lets tsc run the content mappers of a tsconfig.json. In git config,
 * because a clone does not bring that: the flag makes tsc run code that the project names.
 */
const EXTERNAL_CODE = "agent-hook.type-check-code.tsc-external-code";

export const tsc: Checker = {
  key: "tsc",
  extensions: ["ts", "tsx", "mts", "cts"],
  // tsc with no tsconfig.json prints its whole help text and exits 1, so a file without one starts
  // nothing. Only the projects of the changed files run: an old error in another one does not block.
  runs: async (root, files, io) => {
    const projects = await projectsOf(files, "tsconfig.json", root, io);
    if (!projects.length) return [];
    const hasTsc = tscFinder(root, io);
    const allowed = await io.run(["git", "config", "--type=bool", "--get", EXTERNAL_CODE], root);
    const flags = allowed?.stdout.trim() === "true" ? ["--runExternalCode"] : [];
    return Promise.all(
      projects.map(async (project) => {
        const at = await nearest(project, hasTsc);
        const program = at === undefined ? "tsc" : join(root, at, BIN);
        if (!project) return { argv: [program, "--noEmit", ...flags] };
        // With -p from the root, the paths in the errors are relative to the root.
        const config = `${project}/tsconfig.json`;
        return { argv: [program, "--noEmit", "-p", config, ...flags], project: config };
      }),
    );
  },
  advice:
    "Type check failed. Fix the errors above, rerun the relevant checks, then stop. Report any remaining failures.",
};
