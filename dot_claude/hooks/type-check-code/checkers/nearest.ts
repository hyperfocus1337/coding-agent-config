/** Finds the project of a changed file. Not in ../core.ts, which imports each checker. */

import type { Io } from "../core.ts";

/** The first folder that passes `test`, from `folder` up to the repository root, which is "". */
export async function nearest(
  folder: string,
  test: (folder: string) => Promise<boolean>,
): Promise<string | undefined> {
  for (let at = folder; ; at = parent(at)) {
    if (await test(at)) return at;
    if (!at) return undefined;
  }
}

/** The folders that hold `config` and are nearest to one of the `files`, each once. */
export async function projectsOf(
  files: string[],
  config: string,
  root: string,
  io: Io,
): Promise<string[]> {
  const folders = [...new Set(files.map(parent))];
  const found = await Promise.all(
    folders.map((at) => nearest(at, (folder) => io.isFile(join(root, folder, config)))),
  );
  return [...new Set(found.filter((at) => at !== undefined))].sort();
}

const parent = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf("/")));
export const join = (...parts: string[]) => parts.filter(Boolean).join("/");
