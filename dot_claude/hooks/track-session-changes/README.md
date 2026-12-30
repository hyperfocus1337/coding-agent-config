# track-session-changes

Logs each file that an agent session changes, with the tool, the time of the call, the first changed line, and the git blobs of the file before and after the call. The `session-files` skill and the `agent-changed-files` package of the chezmoi repo read the log to find the changes of one session. It works in Claude Code, pi, omp, and Codex.

## What it records

- **A tool that names its files**, such as Edit, Write, or `apply_patch`: those files.
- **A shell call:** the files that differ between a git snapshot before the call and the work tree after it.

A shell call covers only the working directory, the repositories that the session changed before, the folders of each `cd` and `git -C` in the command, and the source directory of a `chezmoi` command that writes there, such as `chezmoi add`. It does not log git-ignored files. [Recorded changes](docs/usage/changes.md) gives the rules for each tool and the limits.

Each session writes one log, `~/.local/state/agent-changes/<agent>/<session id>.tsv`. [The log](docs/usage/log.md) gives its fields. The hook deletes logs after 30 days.

## See the changes of the session

Type `/session-changes` in Claude Code, pi, or omp. It reads the log and uses no model turn. Codex has no extension commands, so it has no `/session-changes`.

| Command                          | Result                                                                                      |
| -------------------------------- | ------------------------------------------------------------------------------------------- |
| `/session-changes`               | Lists each changed repository, and each folder with a changed file outside every repository |
| `/session-changes --files`       | Lists the files of each place too                                                           |
| `/session-changes --diff <path>` | Shows the diff of one file, or of each changed file in a folder                             |

```
> /session-changes --files
Files changed in this session (* uncommitted):

Repositories (1)
  ~/Repositories/acme  2 files  +57 -3  1 uncommitted
    A   docs/setup.md           +45
    M * src/main.ts             +12 -3

Temporary repositories (1)
  /tmp/tmp.example/w   1 file    +5     1 uncommitted
    M * src/main.ts              +5

Outside a repository (1)
  ~/.config/example    1 file    +2
    M   settings.json            +2
```

`A` is added, `M` is modified, and `D` is deleted. [The /session-changes command](docs/usage/command.md) gives the rules for the paths, the numbers, and the limits.

## Requirements

- **git:** each adapter runs `git`.
- **Node 23.6 or later:** `command.ts` needs it, because this version runs `.ts` files without a flag.
- **Codex trust:** Codex runs a hook only after you trust its entry. After a change of an entry, trust the hooks again in the Codex TUI, on the host and in the sandbox. See [`docs/agents/codex.md`](../../../docs/agents/codex.md#trust).

## What you see

Nothing, until you type `/session-changes`. The hook never blocks or changes a tool call, and it sends no output to the model. `command.ts` always exits 0 and prints nothing.

Without the command, the hook shows no message in the transcript or the terminal. Its only output is the session log.

A failure does not change this, see [Failure behavior](docs/usage/failures.md).

## Settings

`TRACK_SESSION_CHANGES_BASH_PATHS` sets which folders of a shell command the hook snapshots: `off`, `cd` (the default), `absolute`, or `all`. `/toggle-hook` cannot turn this hook off. [Settings](docs/usage/settings.md) gives the cost of each value and tells how to remove the hook.

## Docs

[`docs/README.md`](docs/README.md) lists all pages: usage, and the technical pages for a person or an agent that changes the hook. Run the tests with `node test/check.ts`, see [testing](docs/internals/testing.md).
