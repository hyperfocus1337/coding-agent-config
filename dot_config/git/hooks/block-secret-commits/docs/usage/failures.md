# Failure behavior

The two checks fail in opposite directions by design. The betterleaks scan fails open: when it cannot run, it allows the commit. The binary scan fails closed: it blocks each file that it cannot clear.

| Failure                                                                                               | Result                         | What you see                              |
| ----------------------------------------------------------------------------------------------------- | ------------------------------ | ----------------------------------------- |
| `node` missing on the `PATH` of git                                                                   | Each commit blocks             | A block message that names the problem    |
| `node` older than 23.6, or `main.ts` fails                                                            | Each commit blocks             | The error text of `node`                  |
| betterleaks missing                                                                                   | betterleaks scan allows        | Nothing                                   |
| betterleaks missing                                                                                   | Each newly added binary blocks | A binary block message                    |
| Scanner error, report that does not parse, or config that does not parse                              | betterleaks scan allows        | Nothing                                   |
| betterleaks scan reaches the 4 s cap                                                                  | betterleaks scan allows        | A warning with the command to run by hand |
| `betterleaks dir` fails or reaches the cap, a staged blob cannot be read, or a binary exceeds 100 MiB | That binary blocks             | A binary block message                    |
| The scan of the names of new binaries fails or reaches the cap                                        | Each new binary blocks         | A binary block message                    |
| `betterleaks config path` reaches the 4 s cap                                                         | Both scans run                 | Nothing                                   |
| Git cannot list staged binaries, or an error occurs in the binary scan code                           | The commit blocks              | `the binary scan of this commit failed`   |

The hook runs on your own commits too, so a git client without `node` on its `PATH` blocks each commit. An app that you start from the macOS Dock, such as a GUI git client or an editor, can get a shorter `$PATH` than your terminal, so this block can occur there first. Put `node` on the `PATH` of that app.

The capped scan is the one fail-open path that you cannot infer from a clean run, so it gives a warning. A config error stops betterleaks, so a typo in `conf/betterleaks.toml` turns off the whole betterleaks scan with no sign. Run `node test/check.ts` after you edit that file.
