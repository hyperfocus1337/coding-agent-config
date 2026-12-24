# enforce-cli-tools implementation

This file holds the internals of the hook. For what the hook does and how to use it, see the [README](../../README.md).

## One pass over the line

`commandsRun` in `core.ts` reads the command line once, from left to right. Quotes, comments, heredocs and substitutions can each hold the marks of the others: an apostrophe in a comment, a `<<'EOF'` in a string, a `)` in a heredoc. Separate regular expression passes pair such a mark with the wrong partner, which hides a real command or blocks text.

| Function       | Reads                                                                                                           |
| -------------- | --------------------------------------------------------------------------------------------------------------- |
| `list`         | Commands up to a closing mark. It splits them into words and gives each command to `namesOf`                    |
| `quoted`       | A double-quoted string, a `${...}` or the body of an unquoted heredoc, where only a substitution runs           |
| `substitution` | `$( )` and backticks through `list`, and `${...}` through `quoted`                                              |
| `arithmetic`   | `((...))` and `$((...))`, where only a substitution runs                                                        |
| `heredoc`      | The delimiter, and the body, which starts at the next line. `list` jumps over the body at the end of the line   |
| `namesOf`      | The words of one command: it steps over assignments and wrappers, and reads the command string of a shell again |

An unquoted `<<` with no closing line is not a heredoc, because `for ((i = 1 << n; ...))` has the same form.

`((` can start arithmetic or a subshell in a subshell. `arithmetic` first looks for the `))` that closes it. Without that `))`, as in `((npm i); ls)`, `list` reads the text again as commands. `dash` has no `((...))` command and runs it as two subshells. `sh` is `dash` on some systems, so in a script for either of them only `$((...))` is arithmetic.

## The suggestion

`suggest` in `core.ts` uses `commandsRun` to find the places to swap. For each whole-word mention of a banned tool, it changes only that name and reads the line again. If the matcher then finds the tool fewer times, the mention is a command, and `suggest` swaps it. This gives the suggestion the same command positions as the block, also in the string of `bash -c`.

The matcher runs once for each mention. A hook that reaches its timeout lets the call run, so a line gets no suggestion when these runs read more than 1,000,000 characters.

## Why a hook and not a permissions rule

`settings.json` can deny commands directly (`"permissions": {"deny": ["Bash(npm:*)"]}`), and its matcher uses a real parser. This hook exists because a deny rule can only refuse:

- It cannot name the replacement or suggest a corrected command.
- It cannot be exempted for one repo: deny always wins over allow, so nothing can do what `.agent-allow-cli-tools` does.
- pi, omp and Codex do not read it.

If those three points stop mattering, a deny rule plus the line in `rules/tools.md` replaces this directory.
