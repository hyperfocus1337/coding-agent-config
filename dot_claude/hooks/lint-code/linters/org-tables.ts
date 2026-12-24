import type { Linter } from "../core.ts";

/**
 * Reports the 2 kinds of damaged Org table row that org-table-align of format-code keeps: a row
 * with no text, and a row that lost its first pipe. A stray insert in an editor gives both: the
 * text goes into the middle of a row, the pipe stays with the new line, and the other part of the
 * row is no longer a table line. docs/linters/org-tables.md gives the rows that the check leaves.
 * POSIX awk, so the check needs no install. In the C locale, because the awk of macOS stops on a
 * byte that is not valid in a UTF-8 locale.
 */
export const PROGRAM = String.raw`
function report(text) { printf "%s:%d: %s\n", FILENAME, FNR, text; bad = 1 }
function name(line) { sub(/^[ \t]*#\+[a-z]+_/, "", line); sub(/[ \t].*$/, "", line); return line }
{ sub(/\r$/, ""); low = tolower($0) }
block != "" { if (low ~ /^[ \t]*#\+end_/ && name(low) == block) block = ""; next }
low ~ /^[ \t]*#\+begin_/ { block = name(low); row = 0; rule = 0; next }
{
  isrow = $0 ~ /^[ \t]*\|/
  if (isrow && !rule && $0 ~ /^[ \t]*\|([ \t]*\|)*[ \t]*$/)
    report("empty table row: remove it, or give it text")
  else if (!isrow && row && $0 !~ /^[ \t]*#/ && $0 ~ (one ? "[^ \t|].*[|][ \t]*$" : "[^ \t|].*[|].*[|][ \t]*$"))
    report("table row without its first pipe: put the | back")
  rule = isrow && $0 ~ /^[ \t]*\|-/
  if (!rule) one = isrow && $0 ~ /^[ \t]*\|[^|]*\|?[ \t]*$/
  row = isrow
}
END { exit bad }
`;

export const orgTables: Linter = {
  key: "org",
  extensions: ["org"],
  tools: ["awk"],
  command: async (file) => ({ argv: ["awk", PROGRAM, file], env: { LC_ALL: "C" } }),
};
