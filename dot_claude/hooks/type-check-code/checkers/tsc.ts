/** tsc: `tsc --noEmit` on each project with a changed file, for TypeScript. */

import type { Checker, Io } from "../core.ts";

/**
 * The nearest folder that holds the file `name`, from `folder` up to `root`. Folders are relative
 * to `root`, which is "".
 */
async function nearest(
  name: string,
  folder: string,
  root: string,
  io: Io,
): Promise<string | undefined> {
  for (let at = folder; ; at = parent(at)) {
    if (await io.isFile([root, at, name].filter(Boolean).join("/"))) return at;
    if (!at) return undefined;
  }
}

const parent = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf("/")));

export const tsc: Checker = {
  key: "tsc",
  extensions: ["ts", "tsx", "mts", "cts"],
  // tsc with no tsconfig.json prints its whole help text and exits 1, so a file without one starts
  // nothing. Only the projects of the changed files run: an old error in another one does not block.
  runs: async (root, files, io) => {
    const folders = [...new Set(files.map(parent))];
    const found = await Promise.all(folders.map((at) => nearest("tsconfig.json", at, root, io)));
    const projects = [...new Set(found.filter((at) => at !== undefined))].sort();
    return Promise.all(
      projects.map(async (project) => {
        const bin = "node_modules/.bin/tsc";
        const at = await nearest(bin, project, root, io);
        const program = at === undefined ? "tsc" : [root, at, bin].filter(Boolean).join("/");
        if (!project) return { argv: [program, "--noEmit"] };
        // With -p from the root, the paths in the errors are relative to the root.
        const config = `${project}/tsconfig.json`;
        return { argv: [program, "--noEmit", "-p", config], project: config };
      }),
    );
  },
  advice:
    "Type check failed. Fix the errors above, rerun the relevant checks, then stop. Report any remaining failures.",
};
