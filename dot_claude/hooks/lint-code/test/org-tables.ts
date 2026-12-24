/** Unit cases for linters/org-tables.ts, with the real awk. check.ts runs them. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { orgTables } from "../linters/org-tables.ts";
import { settings, stub } from "./stub.ts";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lint-org-tables-"));
try {
  const file = path.join(dir, "a.org");
  const check = async (text: string | Buffer) => {
    fs.writeFileSync(file, text);
    const found = await orgTables.command(file, stub().io, settings);
    const [program = "", ...args] = found?.argv ?? [];
    const env = { ...process.env, LC_ALL: "en_US.UTF-8", ...found?.env };
    const ran = spawnSync(program, args, { encoding: "utf8", env });
    return { status: ran.status, lines: ran.stdout.split("\n").filter(Boolean) };
  };
  // A stray insert: the empty row keeps the pipe, and the other part of the row has none. The
  // same damage with CRLF line ends, and in a table of one column with only a pipe on the row.
  const damaged = "| a | b |\n|---+---|\n| c | d |\n|   |   |\n e | f |\n\ntext\n";
  for (const text of [
    damaged,
    damaged.replaceAll("\n", "\r\n"),
    "| a |\n|---|\n| c |\n|\n e |\n",
  ]) {
    assert.deepEqual(await check(text), {
      status: 1,
      lines: [
        `${file}:4: empty table row: remove it, or give it text`,
        `${file}:5: table row without its first pipe: put the | back`,
      ],
    });
  }
  // A table with rows only, a new table with one empty row below its rule, prose with a pipe
  // that is not next to a table, a keyword line below a table, and a table in a block that
  // shows the end line of a different block.
  assert.deepEqual(
    await check(
      "| a | b |\n|---+---|\n| c | d |\n#+TBLFM: $2=$1 | x |\n\n| h |\n|---|\n|   |\n\n" +
        "a | b |\n\n#+BEGIN_EXAMPLE\n| a |\n#+end_src\n|   |\n x | y |\n#+END_EXAMPLE\n",
    ),
    { status: 0, lines: [] },
  );
  // The awk of macOS stops on a byte that is not valid in the locale, such as Latin-1 text.
  assert.deepEqual(await check(Buffer.from("| a |\n|---|\n| caf\xe9 |\n", "latin1")), {
    status: 0,
    lines: [],
  });
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
