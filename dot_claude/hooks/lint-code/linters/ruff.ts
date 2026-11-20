import type { Linter } from "../core.ts";

/**
 * ruff check finds its own config: pyproject.toml, ruff.toml, or .ruff.toml. --no-cache writes no
 * .ruff_cache folder into the repository; a one-file check gains nothing from it.
 */
export const ruff: Linter = {
  key: "py",
  extensions: ["py"],
  tools: ["ruff"],
  command: async (file) => ({ argv: ["ruff", "check", "--quiet", "--no-cache", file] }),
};
