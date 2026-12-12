# Org tables: awk

The check reports 2 kinds of damaged table row. `org-table-align` of [`format-code`](../../../format-code/README.md) aligns such a table and keeps the damage, so no other tool reports it.

## Rows that the check reports

| Finding                          | Row                                                                                 |
| -------------------------------- | ----------------------------------------------------------------------------------- |
| Empty table row                  | A row in which each cell is empty, or a row that is only one pipe                   |
| Table row without its first pipe | A line directly below a table row that ends with a pipe and does not start with one |

A stray insert in an editor gives both findings. On 2026-12-12 an empty row went into the middle of the last row of a table in Emacs. The first `|` of the row stayed with the empty row, and the other part of the row was no longer a table line.

Only the author knows whether an empty row has a function, so the model gets the finding and no tool fixes it.

## Rows that the check leaves

- **A new table:** an empty row directly below a rule line. Org makes this row when you start a table with a header and a rule.
- **A block:** each line from `#+begin_` to the `#+end_` line of the same block type, such as a table in an example or a pipe in shell code.
- **A keyword line:** a line that starts with `#`, such as `#+TBLFM:`.
- **An empty column:** the check does not compare the cells of different rows.

An empty row in a table that code reads, such as the input of a Babel block, is a finding each time that file changes. Turn the check off for the repository with `/toggle-hook --repo lint-code.awk`.

## Limits

The check runs when an agent stops, on the files that differ from HEAD. It does not run when you commit by hand with no agent turn after the damage.
