/** tsc: `tsc --noEmit` on each project with a changed file, for TypeScript. */

import type { Checker, Io } from "../core.ts";

/** The first folder that passes `test`, from `folder` up to the repository root, which is "". */
async function nearest(
  folder: string,
  test: (folder: string) => Promise<boolean>,
): Promise<string | undefined> {
  for (let at = folder; ; at = parent(at)) {
    if (await test(at)) return at;
    if (!at) return undefined;
  }
}

const parent = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf("/")));
const join = (...parts: string[]) => parts.filter(Boolean).join("/");

/**
 * Whether `folder` holds an installed tsc. Not one in a node_modules with files that git tracks: a
 * clone brings those, so the repository would run its own program at the first stop.
 */
async function hasTsc(root: string, folder: string, io: Io): Promise<boolean> {
  if (!(await io.isProgram(join(root, folder, BIN)))) return false;
  // icase, because node_modules also opens a tracked Node_modules on macOS.
  const modules = `:(icase,literal)${join(folder, "node_modules")}`;
  const tracked = await io.run(["git", "ls-files", "--", modules], root);
  return tracked?.exitCode === 0 && !tracked.stdout;
}

const BIN = "node_modules/.bin/tsc";

export const tsc: Checker = {
  key: "tsc",
  extensions: ["ts", "tsx", "mts", "cts"],
  // tsc with no tsconfig.json prints its whole help text and exits 1, so a file without one starts
  // nothing. Only the projects of the changed files run: an old error in another one does not block.
  runs: async (root, files, io) => {
    const folders = [...new Set(files.map(parent))];
    const found = await Promise.all(
      folders.map((at) => nearest(at, (folder) => io.isFile(join(root, folder, "tsconfig.json")))),
    );
    const projects = [...new Set(found.filter((at) => at !== undefined))].sort();
    return Promise.all(
      projects.map(async (project) => {
        const at = await nearest(project, (folder) => hasTsc(root, folder, io));
        const program = at === undefined ? "tsc" : join(root, at, BIN);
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
