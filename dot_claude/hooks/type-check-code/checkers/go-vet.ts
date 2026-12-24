/** go vet: `go vet ./...` in each Go module with a changed file. It compiles the packages too. */

import type { Checker } from "../core.ts";
import { projectsOf } from "./nearest.ts";

export const goVet: Checker = {
  key: "go-vet",
  extensions: ["go"],
  // Without a go.mod, go vet ./... checks nothing and exits 1, so such a file starts nothing.
  runs: async (root, files, io) =>
    (await projectsOf(files, "go.mod", root, io)).map((module) =>
      module
        ? { argv: ["go", "vet", "-C", module, "./..."], project: `${module}/go.mod` }
        : { argv: ["go", "vet", "./..."] },
    ),
  // The exit code is 1 also when build constraints exclude all files of the module.
  noErrors: /no packages to vet/,
  advice:
    "Go check failed. The paths above are relative to the folder of the go.mod file. Fix the errors, run go vet ./... in that folder again, then stop. Report any remaining failures.",
};
