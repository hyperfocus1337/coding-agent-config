# Settings

`TRACK_SESSION_CHANGES_BASH_PATHS` sets which folders of a Bash command the hook snapshots, in addition to the working directory and the repos in the session log. Each adapter reads it from the environment of the agent at each Bash call, so set it in the shell that starts the agent. An unset or unknown value counts as `cd`.

| Value      | Folders that the hook snapshots                                                                                                                             | Folders per command | Commands with a folder |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ---------------------- |
| `off`      | None                                                                                                                                                        | 0                   | 0 %                    |
| `cd`       | The target of each `cd` or `pushd` at the start of a command, and of each `git -C`, and the source directory of each `chezmoi` command that can write there | 0.36                | 34 %                   |
| `absolute` | Also the folder of each word that starts with `/`, `~/`, or `$HOME/`, also as the value of a `--flag=`                                                      | 1.10                | 63 %                   |
| `all`      | Also the folder of each other word with a `/`, from the working directory or from the last `cd` before it                                                   | 2.02                | 86 %                   |

The counts come from 2419 Bash commands of Claude Code sessions on the host, from 2026-10-26 to 2026-10-29. A folder costs this much on the host:

- **New folder:** one `git rev-parse` of 12 to 24 ms, once per folder per session. `repos.json` keeps the result, also for a folder outside every repo.
- **Extra repo:** a snapshot of about 25 ms at the start of the call and 20 ms at its end. After the session logs a change in that repo, each later Bash call of the session snapshots it too.
- **Wrong changes:** each extra repo also logs the changes that another process makes there during the call, see [Limits](changes.md#limits). A folder that the command only reads, as in `cat ~/other/x`, adds its repo too.

The parse splits words, and it is not a shell parser. A word with a `$` other than `$HOME`, a backtick, or `://` is skipped. A glob counts up to its first `*`, `?`, `[`, or `{`. A quote inside a word splits the word, and the text of a heredoc counts as commands.

The `chezmoi` commands that count are `add`, `chattr`, `destroy`, `edit`, `edit-config-template`, `forget`, `git`, `import`, `init`, `merge`, `merge-all`, `push`, `re-add`, `remove`, `rm`, and `update`. The source directory is the value of `--source` or `-S`, or else `~/.local/share/chezmoi`. The hook does not read `sourceDir` from the chezmoi config. The counts in the table are from before this rule.

The hook does not read `AGENT_HOOKS_DISABLE`. To turn it off for one agent, remove its entries from the files in the "Loaded by" column of the [adapter table](../internals/architecture.md#adapters).
