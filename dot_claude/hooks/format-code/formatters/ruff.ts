import type { Formatter } from "../core.ts";
import { eachFile } from "./each-file.ts";

export const ruff: Formatter = {
  name: "ruff format",
  key: "ruff",
  extensions: ["py", "pyi"],
  // --force-exclude: the exclude list of the ruff config applies also to a file that the command
  // names. --no-cache writes no .ruff_cache folder into the repository.
  runs: eachFile(async (file) => ["ruff", "format", "--no-cache", "--force-exclude", file]),
};
