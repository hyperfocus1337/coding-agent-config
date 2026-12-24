# The session log

Each session writes one log: `~/.local/state/agent-changes/<agent>/<session id>.tsv`, with `claude`, `codex`, `pi`, or `omp` as the agent. Subagent calls carry the session ID of the main session, so they go to the same log. In pi and omp, the session ID is `ctx.sessionManager.getSessionId()`, which is also part of the name of the session file.

The log has one line per file per call, with tab-separated fields:

| Field  | Example                    | Note                                                               |
| ------ | -------------------------- | ------------------------------------------------------------------ |
| start  | `2026-10-14T09:12:03.120Z` | UTC with milliseconds                                              |
| end    | `2026-10-14T09:12:03.480Z` | UTC with milliseconds                                              |
| tool   | `Bash`                     | The tool name of the agent, such as `Edit` or pi's `edit`          |
| status | `M`                        | `A`, `M`, `D`, or `C`. A type change, such as file to link, is `M` |
| repo   | `/Users/me/repo`           | Top of the git work tree. Empty outside a repo                     |
| path   | `/Users/me/repo/x.org`     | Absolute                                                           |
| line   | `412`                      | First changed line after the call. Empty for `D` or unknown        |
| before | `3b18e512dbc8…`            | Git blob ID of the file before the call. Empty for `A`             |
| after  | `9daeafb9864c…`            | Git blob ID of the file after the call. Empty for `D`              |

When a shell call moves `HEAD` of a repo, for example with a commit, the hook also writes a `C` line for that repo. Its path and line are empty, and `before` and `after` hold the commit IDs of `HEAD` before and after the call. `before` is empty for the first commit of a repo. See [Commits](../internals/implementation.md#commits) for the limits.

When one shell call adds more than 1,000 files, each new folder that holds them gets one `A` line, with empty `line`, `before` and `after`, in place of a line per file. A folder of 22,098 files from a `pnpm install` before `node_modules/` was in `.gitignore` made each scan of the log in Emacs take seconds. The files outside such folders keep a line each.

A line with 7 fields has no `before` and `after`. A blob ID is empty also when the hook cannot know it, see [Blobs](#blobs). The `agent-changed-files` package reads the blobs to find the changes of one session in a file.

## Blobs

The hook stores the blobs of each logged file in `~/.local/state/agent-changes/<agent>/<session id>/objects/`, a git object directory beside the log. In the devcontainer, the bind mount of the log tree puts these blobs on the host disk too. The hook reads the objects of the repo as an alternate, so it does not copy a blob that the repo holds.

`git hash-object -w` writes each blob, so a blob gets the filters of the repo attributes, as with `git add`.

| Tool                         | Before blob                                                                                | After blob       |
| ---------------------------- | ------------------------------------------------------------------------------------------ | ---------------- |
| Claude Code Edit and Write   | `originalFile` of the result, with the line endings of the file. Else a rebuild of an Edit | The file on disk |
| Claude Code NotebookEdit     | `original_file` of the result                                                              | The file on disk |
| pi and omp `edit`, `write`   | The files that the input names, read at the tool call                                      | The file on disk |
| Bash, `apply_patch`          | The index entry of the file in the snapshot of the call                                    | The file on disk |
| A file that the call made    | None                                                                                       | As above         |
| A file that the call deleted | As above                                                                                   | None             |

The blob of a symbolic link that a shell call made or changed holds the target of the link, as in git.

A before blob is missing in these cases:

- A file with mixed line endings.
- A file that is not UTF-8, because the text that the hook gets does not hold its bytes. In Claude Code, this includes a UTF-8 file that held the character U+FFFD before the call, because the hook cannot tell the two apart.
- An Edit whose rebuild fails.
- An omp edit that names its files only inside its patch.
- An `apply_patch` file outside every snapshot repo.

An after blob is missing for a file that git cannot read, a file that is gone at the end of the call, a named pipe, and a submodule.
