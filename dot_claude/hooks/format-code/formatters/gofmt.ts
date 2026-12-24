import type { Formatter } from "../core.ts";
import { eachFile } from "./each-file.ts";

const perFile = eachFile(async (file) => ["gofmt", "-w", file]);

export const gofmt: Formatter = {
  name: "gofmt",
  key: "gofmt",
  extensions: ["go"],
  // `go fmt ./...` skips these folders too: vendor holds copies that must stay equal to their
  // module, and testdata can hold files that are unformatted on purpose.
  runs: (files, cwd, io) =>
    perFile(
      files.filter((file) => !/\/(vendor|testdata)\//.test(file)),
      cwd,
      io,
    ),
};
