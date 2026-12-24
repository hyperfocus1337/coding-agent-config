import type { Formatter } from "../core.ts";
import { eachFile } from "./each-file.ts";

export const terraform: Formatter = {
  name: "terraform fmt",
  key: "terraform",
  extensions: ["tf", "tfvars", "tftest.hcl"],
  runs: eachFile(async (file) => ["terraform", "fmt", "-no-color", file]),
};

/** The OpenTofu files, which terraform fmt refuses. The key of terraform turns it off too. */
export const tofu: Formatter = {
  name: "tofu fmt",
  key: "terraform",
  extensions: ["tofu", "tofutest.hcl"],
  runs: eachFile(async (file) => ["tofu", "fmt", "-no-color", file]),
};
