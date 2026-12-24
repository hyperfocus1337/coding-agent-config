# Recorded changes

## Tools and events

| Agent and tool                        | Events                                                            | Files                                                    | Line                                                                             |
| ------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Claude Code Edit, Write               | `tool.call`, after `next`                                         | `file_path` of the input                                 | First hunk of `structuredPatch` in the result. A new file has no hunks: line 1   |
| Claude Code NotebookEdit              | `tool.call`, after `next`                                         | `notebook_path` of the input                             | First line that differs between `original_file` and `updated_file` of the result |
| Claude Code Bash                      | `tool.call`, before and after `next`                              | Snapshot difference                                      | First hunk of `git diff-files -p -U0`                                            |
| Codex Bash                            | `PreToolUse`, `PostToolUse`, also after a failed command          | Snapshot difference                                      | The same                                                                         |
| Codex `apply_patch`                   | `PreToolUse`, `PostToolUse`                                       | `*** Add/Update/Delete File`, `Move to`                  | From the snapshot. A new file outside it: 1                                      |
| pi and omp `bash`                     | `tool_call`, `tool_result`                                        | Snapshot difference                                      | The same as Bash                                                                 |
| omp `eval` and `resolve`              | `tool_call`, `tool_result`                                        | Snapshot difference                                      | The same as Bash                                                                 |
| pi and omp `edit`                     | `tool_call`, `tool_result`                                        | pi: the input `path`. omp: each file of the tool details | `firstChangedLine` of the details. An omp file it creates: 1                     |
| pi and omp `write`                    | `tool_call`, `tool_result`                                        | The input `path`                                         | The old file, read at the call, against the file after it                        |
| Claude Code format after a REPL block | `PostToolUse` `REPL` command hook, `turn.complete`, `session.end` | Files of the block that changed after their last line    | First hunk of the blob diff                                                      |
| Each agent                            | Session start                                                     | None: deletes logs and state after 30 days               | None                                                                             |

A snapshot difference is the set of files that differ between the work tree after the call and a git index of the work tree before it, see [Snapshots](../internals/architecture.md#snapshots).

In code mode, `format-code` formats the files of a `REPL` block at the end of the block, after this hook logged them. Then `command.ts` runs in the same command entry and logs a `Format` line for each file of the block whose text differs from the after blob of its last line, see [Format after a REPL block](../internals/implementation.md#format-after-a-repl-block).

## Failed and denied calls

- **Bash:** a failed call logs its changes, because a command that fails can still write files.
- **Edit, Write, NotebookEdit, pi `edit`, and pi `write`:** a failed call logs nothing.
- **pi and omp `isError`:** another extension can set `isError` on an `edit` or `write` that succeeded, as `lint-code` does when a linter fails. Such a result logs the files that differ from their text at the call.
- **Denied calls:** in Claude Code, a call that another hook denies logs nothing.
- **Unchanged files:** a pi `write` that leaves the file as it was logs nothing.

A tool that names its files also logs a file outside every repo and a git-ignored file.

## omp edits and other tools

An omp edit can change several files, delete a file, or move one. A delete logs `D`, and a move logs the old path as `D` and the new path as `A`.

An omp `ast_edit` changes files only when `resolve` applies its preview. omp runs `resolve` as a command of the `bash` tool, so the snapshot of that Bash call logs the files with the tool `bash`. When `bash` is off, `resolve` is a tool of its own, and its snapshot logs them with the tool `resolve`. This is the behavior of omp 19.1.0 and later.

The hook does not log other tools that write files, for example a tool of another extension.

## Limits

- A Bash call snapshots only the repo of its working directory, the repos in the session log, and the repos of the folders that the command names, see [Settings](settings.md). So at the default setting, a Bash write to another repo without a `cd` there, such as `cp x ~/other/y`, is not logged until a tool that names its files changes that repo, or a call runs with its working directory there. Bash writes to git-ignored files are not logged.
- A Bash snapshot cannot tell which process wrote a file. A file that another process changes during the call is logged as a change of the call. The overlap filter of the `agent-changed-files` package drops such a write when another session logged it with a tool path.
- A background Bash call (`run_in_background`) returns before the command ends, so the hook misses its later writes.
- In Claude Code, the mod reads a file through `$.fs`, which refuses a file over 4 MiB, and `$.process.run` keeps 4 MiB of output. So a session log over 4 MiB gives no touched repos, an Edit of a file over 4 MiB gets no before blob, and a patch over 4 MiB gives the paths with an empty line. `command.ts` and `pi.ts` read up to 64 MiB of output.
- A Codex call that a hook denies leaves a pending file and its index links. An omp call that gets no `tool_result` leaves its index links. A snapshot that a timeout stops leaves its copy of the index. The prune deletes them after one day.
- A file whose path holds a tab or a newline gets no line, because these characters separate the fields and the lines of the log.
- A file that a tool names through a link to a folder in a repo gets the path in that repo, not the path through the link.
- The paths in an omp log keep the logical working directory, for example `/tmp/x`. pi logs the resolved path, `/private/tmp/x` on macOS.
- The prune deletes the `objects/` of a session when both its log and its state are gone, so after 30 days of no use.
- A blob ID is the SHA-1 of git. A repo with SHA-256 object names gets IDs that it does not hold.
- `/clear` in Claude Code and `/new` in Pi start a new session id, and the changes before it stay in the log of the old session. See [docs/internals/improvements.md](../internals/improvements.md) for a proposed fix.
