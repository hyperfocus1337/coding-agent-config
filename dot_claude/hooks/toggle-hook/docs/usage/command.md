# The /toggle-hook command

## Arguments

The hook checks nothing. It runs when you type `/toggle-hook`, and the argument selects the result:

| Argument                        | Result                                                                                            |
| ------------------------------- | ------------------------------------------------------------------------------------------------- |
| None, or a flag alone           | Lists the state of each hook and tool, and the scope that moves it off its default                |
| A hook name, or `<hook>.<tool>` | Flips that hook or tool until you quit, and prints its new state, for example `format-code.oxfmt` |
| `all`                           | Turns all 5 hooks off until you quit, or turns all of them on again when one or more are off      |
| `--repo` and a hook name        | Flips that hook in the session repository                                                         |
| `--repo` and `<hook>.<tool>`    | Flips one formatter or linter in the session repository, for example `--repo lint-code.ruff`      |
| `--repo all`                    | Turns all 5 hooks off in the session repository, or on again when one or more are off             |
| `--global` and a name, or `all` | As `--repo`, in the global git config                                                             |
| A guard name                    | Changes nothing, and names the escape hatch of that guard                                         |
| Any other text                  | Changes nothing, and lists the hook names                                                         |

A space can replace the dot of a tool name: `format-code oxfmt` is the same as `format-code.oxfmt`.

The session scope does not reach the git hook that formats a commit. When you turn off `format-code`, one of its tools, or `all` for the session, the command says so and names `--repo`.

Completion matches any part of a hook name, without case sensitivity. For example, `--repo destructive` suggests `block-destructive-commands`, and `--repo shfmt` suggests `format-code.shfmt`. Selecting a suggestion preserves the scope flag.

The first word suggests the flags, the hook and tool names, and `all`. After `--repo` or `--global`, it suggests the names and `all`. In Claude Code, the list shows only after you type one letter of the word, because the engine sends no completion request for an empty word.

The session can only turn a hook off. A hook or tool that git config turns off stays off when you flip it with no flag: the command then changes nothing and names the flag to use.

## Output

The command prints the state of the hooks, or the new state of one hook. The list starts with a summary line, then gives one row for each hook and tool: the name, the state, and the scope that turns it off. This example leaves out the tools of `lint-code`:

```
> /toggle-hook
hooks off: format-code.oxfmt, format-code.shfmt (repo), lint-prose
format-code                 on
  oxfmt                     off  session
  org-tables                on
  terraform                 on
  shfmt                     off  repo
  ruff                      on
  gofmt                     on
lint-code                   on
lint-prose                  off  session
type-check-code             on
  tsc                       on
  pyrefly                   on
  go-vet                    on
block-destructive-commands  on

> /toggle-hook format-code.oxfmt
format-code.oxfmt is off until you quit the agent. This does not change how a commit is formatted: use --repo for that.

> /toggle-hook --repo format-code.shfmt
format-code.shfmt is on for this repository.

> /toggle-hook --global lint-prose
lint-prose is off in the global git config.
```

While a hook is off, the status line shows `hooks off: <names>`. A name that git config turns off has `(repo)` or `(global)` after it, for example `hooks off: format-code.oxfmt, format-code.shfmt (repo), lint-prose`. The status line reads the git config when the session starts and after each command, not when the session folder changes.
