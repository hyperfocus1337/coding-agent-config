# Testing track-session-changes

[`test/check.ts`](../../test/check.ts) first imports the unit cases of the agent parsers: [`test/claude.ts`](../../test/claude.ts) for [`claude.ts`](../../claude.ts) and [`test/codex.ts`](../../test/codex.ts) for [`codex.ts`](../../codex.ts). They are plain asserts, so a failed one stops the run. Then `test/check.ts` checks the parsers of [`core.ts`](../../core.ts) in-process and runs `command.ts` as a child process with a scratch `HOME`, around file changes in scratch repos. It also runs the mod, `pi.ts`, and `omp.ts` with stubs over the real files.

## Requirements

- **Node 23.6 or later:** runs `.ts` files without a flag.
- **git:** the cases make scratch repos, and the hook snapshots them.
- **bash:** the cases make file changes through `bash -c`.

## Run the tests

Run the check from the hook folder:

```sh
node test/check.ts
```

The check prints one `FAIL` line for each failed case, with the assertion message under it. Then it prints `<n> checks pass`, or `<n> checks, some failed` and exits with code 1.

`just hooks-check` runs this check with the checks of the other hooks:

```sh
just hooks-check
```

## Settings

- **`PI_PACKAGE`:** the path of the installed pi package. The last case reads the pi types there, and it is skipped when the variable is not set. `just hooks-check` sets it.
- **`TRACK_HOOK=<path>`:** runs the `command.ts` cases against another command hook. On 2026-10-19 all 56 checks passed against the `hook.ts` from before the mod.

## What the cases check

### The parsers and the command hook

| Group                                  | Cases                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude Code parsers (`test/claude.ts`) | The line of an Edit and a Write, the CRLF line endings of `originalFile`, and the rebuild of an Edit: an equal text before the hunk, tabs, an occurrence that reaches past its hunk, `replaceAll`, an empty `newString`, and a patch that does not fit                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Codex parser (`test/codex.ts`)         | The `apply_patch` paths: add, update, delete, move, relative and absolute                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Core parsers                           | The line of a pi write and of a `-U0` hunk, the diff header, and the folders of a Bash command at each setting                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Hook runs                              | Add, modify, and delete with lines, a pure deletion, parallel and overlapping calls, a failed call, the repo cache and a cached miss before a `git init`, Edit and Write payloads, the touched repos, the repo of a `cd` in the command and the `off` setting, `apply_patch`, also through a link to a folder, a symlinked `cwd`, a repo without commits, the `C` line of a commit with a detached `HEAD`, a packed ref, and the first commit of a repo, no `C` line for a commit between calls or a detach, a bad session ID, a `cwd` behind a link to a folder in a repo, a file in `.git` and in a bare repo, a path with a tab or a newline, a path that git cannot add, a repo path with a colon, the prune of logs, state, pending calls, call indexes, and index copies, and the `Format` line at a REPL block end |
| Blobs                                  | The before and after blobs of a Bash call, a file that git cannot read, new links and named pipes, a link in place of a folder, a file that is not UTF-8, a U+FFFD that an Edit adds, a half-made `blobs.git`, an Edit with and without `originalFile`, a CRLF file and a file with mixed line endings, a Write that creates in and outside a repo, a NotebookEdit and `apply_patch`, the blob of git in a repo whose attributes convert CRLF, and the prune of the session objects                                                                                                                                                                                                                                                                                                                                       |

### The mod and the extensions

| Group             | Cases                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The mod           | A stub `$` over the real files: a Bash call, a Bash call with a `cd` to another repo, new links, a denied call, a call that throws, an Edit, a failed Edit, a NotebookEdit, the prune at `session.start`, and the `Format` line at a main-loop `turn.complete`                                                                                                                                                                                                                                                                                                         |
| `pi.ts`, `omp.ts` | A stub pi: the edit parsers with the details of real pi and omp edits, a bash call with a pi call ID, a bash call with a `cd` to another repo, a write that creates, updates, and leaves a file as it was, an edit and a write with `isError` that changed the file, the path rules of pi, a call with no `tool_result`, a named pipe, a file that is gone at the end, an omp edit, a failed edit, the before blobs of an omp edit of two files, and the git snapshot around an omp `eval` and `resolve`. The last case reads the installed pi package at `PI_PACKAGE` |
