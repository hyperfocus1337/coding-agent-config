/** Unit cases for formatters/gofmt.ts. check.ts runs them. */
import assert from "node:assert/strict";
import { gofmt } from "../formatters/gofmt.ts";

// One run for each file, in its folder, and none for a file below vendor or testdata.
assert.deepEqual(
  await gofmt.runs(
    ["/a/x.go", "/a/vendor/example.com/b/y.go", "/a/testdata/z.go", "/a/myvendor/w.go"],
    "/",
    {} as never,
  ),
  [
    { argv: ["gofmt", "-w", "/a/x.go"], cwd: "/a" },
    { argv: ["gofmt", "-w", "/a/myvendor/w.go"], cwd: "/a/myvendor" },
  ],
);
