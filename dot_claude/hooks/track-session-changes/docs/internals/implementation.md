# Implementation notes

How [`core.ts`](../../core.ts) takes a snapshot and finds the first changed line, and how each adapter calls it. [README.md](../../README.md) describes what the hook does for you, and this file is for a person who changes the code. [research.md](research.md) gives the measured cost, and [testing.md](testing.md) gives the tests.

The probes ran on 2026-10-14 with node 26.10.0, git 2.55.0 and 2.56.0, Claude Code, and Codex CLI 0.160.1. The core became async over an `Io` on 2026-10-19, so that Claude Code runs it as a mod, see [`docs/hooks/decisions.md`](../../../../../docs/hooks/decisions.md#track-session-changes-runs-as-a-mod).

## Payloads

Probes with a scratch settings file and a disposable session showed these payloads:

| Agent       | Event and tool                                         | Fields the hook reads                                                                    |
| ----------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| Claude Code | `PostToolUse` Edit and Write                           | `tool_input.file_path`, `duration_ms`, `tool_response` with `type` and `structuredPatch` |
| Claude Code | `PreToolUse`, `PostToolUse`, `PostToolUseFailure` Bash | `session_id`, `tool_use_id`, `cwd`                                                       |
| Claude Code | Mod `tool.call`, all four tools                        | `$.session.id()`, `$.session.cwd()` before `next`, `result` of `next` for the file tools |
| Codex       | `PreToolUse`, `PostToolUse` Bash and `apply_patch`     | `session_id`, `tool_use_id` (`exec-<uuid>`), `cwd`, `tool_input.command`                 |
| Claude Code | `PostToolUse`, `PostToolUseFailure` REPL               | `session_id`, `duration_ms`                                                              |
| Codex       | `SessionStart`                                         | None. The event only starts the prune                                                    |

The mod gets the same data as the command hook. On 2026-10-19 (spike 3, Claude Code 2.1.303), the `result` of an Edit and a Write held the same fields and values as `tool_response`, and `$.session.cwd()` before `next` gave the same folder as the `cwd` of `PreToolUse`, also after a `cd`. In a live test, a Bash call of a subagent went to the log of the main session.

Codex needs trust in the TUI for each new `hooks.json` entry, on the host and in the devcontainer. The probes used `codex exec --dangerously-bypass-hook-trust`.

Codex starts a second session for its memories, with its own session ID and `cwd` `~/.codex/memories`. Its `SessionStart` only runs the prune.

The `tool_response` of a Claude Code Edit or Write has the same fields as the `toolUseResult` of the same call in the transcript, but not always the same values. On 2026-10-14, with Claude Code 2.1.300, `tool_response` had the full `originalFile` for files up to 2 MB, while the transcript stored `null` for each file of 44 KB or more. So a transcript does not show what the hook receives.

Claude Code sends `cwd` and `file_path` as resolved paths, for example `/private/tmp/x`, not `/tmp/x`.

Codex sends `PostToolUse` also after a command that exits non-zero, with `tool_response` `""`. Codex has no `PostToolUseFailure` event.

## Log place

All agents log to one tree, `~/.local/state/agent-changes/`, and not next to each agent log. In a container, a bind mount puts the same tree on the host disk, so the `agent-changed-files` package reads all logs with one `rg` and no `docker exec`. The snapshot state does not go on the bind mount: the hook rewrites it at each call, so it stays on the local disk of the host or the container.

| Shared directory                                 | Next to each agent log                       |
| ------------------------------------------------ | -------------------------------------------- |
| One path rule in the hook and the package        | One rule per agent, and Codex breaks it      |
| One `rg` over one tree, host and container       | One glob per agent                           |
| The overlap filter reads all agents in one place | It must collect four layouts                 |
| A change of an agent log layout has no effect    | The hook breaks with no error                |
| Needs its own prune                              | Goes away with the old sessions of the agent |

## Design options not taken

| Option                            | Why not                                                                  |
| --------------------------------- | ------------------------------------------------------------------------ |
| A shell script for Bash calls     | Saves 0.06 s per Bash call, but gives two implementations that can drift |
| A fixed list of repos to snapshot | Each Bash call pays for each repo in the list                            |
| A snapshot with git-ignored files | Slow in repos with `node_modules`, build output, or caches               |

## Line of an Edit or Write

`structuredPatch` holds hunks with three context lines. The first changed line is `newStart` plus the count of context lines (` ` prefix) before the first `+` or `-` line.

A pure deletion gives the line that now sits where the deleted lines were. A Write that creates a file has an empty `structuredPatch`, so the line is 1.

The mod takes the start of the call before `next`. `command.ts` takes the end minus `duration_ms`, because Edit and Write have no `PreToolUse` hook there.

The repo field of an Edit, a Write, a NotebookEdit, or a pi or omp write comes from `repos.json` too, see [Snapshot](#snapshot), so `rev-parse` runs once per directory per session. On 2026-10-14 on the host, an Edit hook run took 75 ms with the cache and 104 ms with a `rev-parse` at each call.

## Snapshot

A Bash call starts 2 git processes per repo when it changes nothing, 3 when it adds a file, and 4 when it modifies a tracked file:

1. The start of the call finds the repos. `rev-parse --show-cdup --path-format=absolute --git-path objects --git-path index --show-toplevel` gives the repo top, the object directory, and the repo index in one process. `repos.json` keeps the result per directory, so `rev-parse` runs once per directory per session.
2. The start of the call runs `git add -A --ignore-errors` on a copy of the session index of the repo, links the copy to `calls/<id>.<n>.<ms>.index`, and renames the copy back to the session index.
3. The end of the call runs `git --no-optional-locks status --porcelain=v2 -z --untracked-files=all --no-renames --ignore-submodules=dirty` against the link: the work tree column gives `M` and `D`, and an untracked file gives `A`. Over 1,000 `A` files, a second `git status --untracked-files=normal` gives the new folders, and each folder that holds one of the files gets one `A` line in place of its files, with no blob. A nested repo also shows as a new folder there, but none of the files is in it, so it gets no line.
4. When a file was added or changed, one `git hash-object -w --stdin-paths` writes the after blobs, see [Blobs](#blobs).
5. Only when a tracked file changed, the end of the call runs `diff-files -p -U0 --diff-filter=MT` against the link for the lines.

### Repo lookup

The top is `cwd` plus `--show-cdup`, so it keeps symlinks. `--show-toplevel` resolves them, so it counts only when a link leads to a folder below the top, because no parent of that link is the top. Then the log names the resolved path of each file. An entry of `repos.json` for such a folder never holds, so each call runs `rev-parse` again. In `.git` and in a bare repo, git gives no top, so a file there counts as outside every repo.

An entry of `repos.json` holds while `<top>/.git` exists and no directory between the directory and the top has a `.git`. A directory outside every repo is kept as null, which holds while no directory from it up to `/` has a `.git`, so a later `git init` or clone there counts. Before 2026-10-29 a miss was not kept, and each Bash call ran `rev-parse` again for a working directory outside every repo, 12 to 24 ms on the host. The folders of a Bash command made misses common: `/tmp`, `/dev`, and target directories of chezmoi such as `~/.claude/commands`.

### Folders of a Bash command

The folders of a Bash command come from `commandDirs`, see [Settings](../usage/settings.md). Before 2026-10-29 a Bash call snapshotted only the repo of its working directory and the repos in the session log. A session that ran in the chezmoi repo and wrote to coding-agent-config with `cd ~/Repositories/agents/coding-agent-config && cp …` logged nothing, and the agent overview showed no session for those files.

Before 2026-12-26 `chezmoi add` had the same gap: a session in coding-agent-sandbox added three files to the chezmoi repo, and the command named only the target files, not the source directory. `commandDirs` now gives the source directory for the `chezmoi` commands that can write there. Commands such as `chezmoi diff` and `chezmoi apply` do not write there, so they add no snapshot.

### Index and object files

`GIT_OBJECT_DIRECTORY` points at the session `objects/`, and `GIT_ALTERNATE_OBJECT_DIRECTORIES` at the repo objects, so git reads the repo objects and writes new objects only to the session. The alternates are a list with colons, so a repo path that has a colon goes in as a quoted string. git does not find a repo when the folder in `GIT_OBJECT_DIRECTORY` does not exist, so the core makes it first.

The first snapshot starts from a copy of the repo index. Each later one starts from the session index, so git rehashes only the files whose stat changed since the last call. Parallel calls share the index, so each snapshot works on a copy and renames it back.

git writes an index to a new file and renames it, so the link keeps the index of the call while a parallel call replaces the session index. The link also keeps the mtime of the index, so its name holds the time it was made, which the prune reads. Before the mod, the prune read the `ctime` of the link, which `$.fs.stat` does not give.

Where a link fails, the hook copies the file and keeps its mtime. `$.fs` has no call for a link or an append, and has `copy`, `rename`, and `remove` only since Claude Code 2.1.333. The mod supports older versions, so it runs `ln`, `cp -p`, `mv`, `rm -rf`, and `sh -c 'cat >>"$1"'`.

git trusts the stat data of an entry only when the entry is older than the index file, so the copy of step 2 gets the mtime of its source too. A copy with a new mtime makes git miss a rewrite of the same size in the same second. On 2026-10-14, 7 runs of 60 random calls gave the same lines with a copy that gets a new mtime and with a copy that keeps the mtime, except one such write: the first copy missed it, and the second logged it.

### Paths that git cannot add

Without `--ignore-errors`, one path that git cannot add stops `git add -A`, and the hook then logged no shell change in that repo. Examples are a file that git cannot read and a nested repo with no commit. With it, git adds the other paths and exits 1. Such a path also differs from the index at the end of the call, so the start keeps its `git status` entry, and the end leaves out each entry that is the same. An entry with only a staged change is not kept, because the end does not use it.

git also stops `diff-files` at a tracked file that it cannot read, so the patch then names only the other files.

### Stored blobs

`update-index --info-only` stores no blobs, so a diff has names and blob IDs but no content to diff. `git add -A` stores the blobs, so the diff can read the side before the call. A blob is stored once per content, so only new versions cost disk.

The first snapshot stores the blob of each dirty and untracked file that git does not ignore. After the first snapshot of the chezmoi repo, `objects/` held 276 KB. On 2026-10-14 the largest session state was 1.3 MB, so the hook has no size limit.

### Data for the end of the call

The start of the call gives the end the repo records and the link paths, so the end needs no `rev-parse`, and a different `cwd` after the call does not change which repos it compares. The mod and `pi.ts` keep these records in memory. `command.ts` runs once for each event, so it writes them to `pending/<tool_use_id>`.

When another hook denies a call in Claude Code, the mod removes the links and logs nothing.

## Line of a Bash change

The first `@@ -a,b +c,d @@` after each `diff --git` header of the patch gives the line: `c`, or `c + 1` when `d` is 0 (a pure deletion sits after line `c`). A new file gets line 1, and a deleted file no line. `T` (type change) becomes `M`.

The patch parse reads the path from the `diff --git a/P b/P` header. Both sides of a `diff-files` header hold the same path, so P is the first half.

`core.quotePath=false` makes git quote only a path with a control character, a quote, or a backslash. `headerPath` decodes that C quoting.

`--no-ext-diff`, `--no-textconv`, and the explicit prefixes keep user diff settings out of the output. A binary file has no hunk, so its line is empty.

A patch larger than 64 MiB, or 4 MiB in the mod, is cut, and the paths stay with an empty line. `--ignore-submodules=dirty` logs a submodule only when its commit moves, and does not look into its work tree.

## Commits

A commit changes no file in the work tree, so the snapshot does not see it. The start of a shell call reads `HEAD` of each repo that it snapshots, and the end reads it again. When `HEAD` moved to a commit, the end logs a `C` line with the two commit IDs. A move to no commit, as in `git checkout --orphan`, logs nothing. The `agent-changed-files` package reads these lines to tell which lines of a file went into a commit of the session.

`headOf` reads `HEAD` from the files of the repo, so a call starts no extra git process:

1. A detached `HEAD` holds the commit ID.
2. Else `HEAD` names a ref. The loose ref file in the common git directory, the parent of the object directory, holds the ID.
3. Else the line of the ref in `packed-refs` holds it, for example after `git pack-refs` or `git gc`.
4. Else `git rev-parse --verify -q HEAD` runs: in a reftable repo, or in a repo with no commit.

The limits:

- A `HEAD` that moves in the window of the call counts for the call. A commit from a terminal, or from a parallel call, in that window gets a `C` line too.
- Two parallel calls of one session that both span a commit both log it.
- A commit outside every shell call, such as a commit from a terminal between two calls, gets no line.
- `apply_patch` names its files and cannot commit, so its end does not read `HEAD`.

The reflog of each repo names the command of each move. It could tell a commit of the call from a commit of the terminal, at the cost of one more read per repo.

## Blobs

Each log line holds the blob IDs of the file before and after the call, see [README.md](../usage/log.md#blobs). The `agent-changed-files` package diffs them to find the lines that one session changed, also after other writes and after a commit.

### Blob writes

`git hash-object -w` writes each blob. Before the mod, the hook wrote most blobs in-process, with `node:crypto` and `node:zlib`, in 0.2 to 3.3 ms against 10 to 14 ms for a git start.

The mod has no zlib, and `$.fs.write` takes bytes only since Claude Code 2.1.333, so it cannot write a loose object. So the core starts git once for each tool call that names its file, and once per repo at the end of a Bash call:

| Call                          | git command                                                                                                                    |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Edit, Write, pi edit or write | `hash-object -w --stdin --path=<file> <file>`: the before text on stdin, then the file on disk                                 |
| Bash, `apply_patch`           | `hash-object -w --stdin-paths`, with the changed files on stdin                                                                |
| A symbolic link, after Bash   | `update-index --add --remove --replace -z --stdin` and `ls-files -s` on the index of the call, after the patch                 |
| A file outside every repo     | `--git-dir=<state>/blobs.git hash-object -w --no-filters`. git writes no object outside a repo, so an empty bare repo takes it |

git stops at the first file that it cannot read and writes no ID for the files after it, so the core starts git again for those files. A path with a newline cannot go through `--stdin-paths`, and gets no log line.

`hash-object` follows a link, so it gives the blob of the target file, fails for a link to a folder, and waits forever for a link to a named pipe. So the end of a Bash call looks at the kind of each path: a file goes to `hash-object`, a link goes to `update-index`, and another kind gets no blob. `--replace` lets a link take the place of a folder that the index still holds.

git makes `blobs.git` in steps, and two parallel calls can need it at the same time. So the core looks for its `HEAD`, not for the folder, and runs `git init` again when it is missing.

### Git filters

git applies the clean filter of the attributes when it hashes a file: `filter=lfs`, `ident`, `working-tree-encoding`, and the end of line conversion of `text`, `eol` and `crlf`. `--path=<file>` and the paths of `--stdin-paths` make git apply the filters of that file, as `git add` does, so the after blob of a file has the ID that the repo gives it.

Before the mod, the hook read the attribute files itself, called git only when they named a filter, and did not read `core.autocrlf`. Now git also applies `core.autocrlf`. Outside a repo there are no attributes, so `--no-filters` keeps the bytes.

### Before blob of an Edit or a Write

`tool_response` holds `originalFile`, the file text before the call. On 2026-10-14 two scratch sessions (Claude Code 2.1.300) wrote each `PostToolUse` input to a file, and `originalFile` held the exact text for each Edit and each Write that updates, for files of 28 bytes to 2 MB, for a second edit of the same file, and for a file with tabs. Do not use transcripts to check this, see [Payloads](#payloads).

`originalFile` has LF line endings, but the Edit keeps the CRLF line endings of the file on disk. When each line of the file after the call ends in CRLF, `lineEndings` changes each LF of `originalFile` to CRLF. A file with mixed line endings gets no before blob.

When `originalFile` is missing, `rebuildOriginal` builds the text from the file after the Edit. Undoing the hunks of `structuredPatch` alone is wrong, because `structuredPatch` shows a tab as two spaces: on 192 transcript results with `originalFile`, this undo gave a wrong text for 5, all in files with tabs.

The rebuild puts `oldString` back in place of `newString` at an occurrence that overlaps a hunk, then checks the old side of each hunk, with tabs as two spaces. With `replaceAll`, it does this at each occurrence that overlaps a hunk. An occurrence must overlap a hunk, not lie in it: when `oldString` and `newString` share many first or last lines, the hunk holds only the changed lines and 3 context lines.

An empty `newString` leaves no text to find, so each offset of a hunk is a place to try. When no place passes the check, the hook stores no before blob, so the rebuild never gives a wrong blob. A file of several MB with many places gives up early, because each try copies the file.

On 184 Edit results with a known before text (176 from transcripts, 8 hook inputs), the rebuild gave the exact text for all 184.

The mod could read the file before `next`, but `originalFile` already holds the text, and the read would cost a `$` call for each Edit.

### Before blob of a Bash call

`git status --porcelain=v2` against the index of the call prints `hI`, the blob ID of each changed tracked file in that index, so the before blob needs no extra git start. The blob is in the session `objects/`, from the snapshot, or in the repo. An untracked file has no before blob.

### After blob

The after blob is the file on disk at the end event. Another writer can change the file between the end of the tool and the hash, but that window is a few milliseconds.

The mod must hash the file after the formatter mods write it. The first folder of `CLAUDE_CODE_PLUGIN_DIRS` is the outermost hook, so its code after `next` runs last. A probe on 2026-11-01 (Claude Code 2.1.316) with two `session.start` mods showed this order for `--plugin-dir` and for the variable, in list order and not in name order.

`dot_claude/modify_private_settings.json.tmpl` puts the mod before `format-code`. `lint-prose`, which reads the log, and `enforce-cli-tools`, which only denies, come before it. Before, it came after `format-oxfmt`, so the log kept the text before oxfmt. When oxfmt changed the lines of a single Edit, such as by padding a Markdown table again, agent-changed-files found no session line on disk and showed the file under "Other changes".

For a NotebookEdit, the file on disk is the after blob and not `updated_file`, because `updated_file` can format the JSON in another way. Then the after blob of a call is equal to the before blob of the next call by another tool, which the package needs to join calls into a run.

### Format after a REPL block

In code mode, `format-code` defers the calls of a `REPL` block and formats their files at the end of the block, see [format-code code mode](../../../format-code/docs/internals/code-mode.md). The mod logged those calls before that format, so the after blob of each line is the unformatted text. Then agent-changed-files would find no session line on disk, as above.

So `reconcile` in `core.ts` logs the format as a line of its own, with tool `Format` and status `M`. Its before blob is the after blob of the last line of the file, so the package joins the two lines. It takes each file whose last line ended in the window, and logs it only when the file on disk differs. `git diff -U0` of the two blobs gives the line.

A link whose last line is from Bash is left out, because its blob is the target text. A link that an Edit or a Write named has the blob of its target file, so it stays in.

Three places call `reconcile`:

- The `PostToolUse` and `PostToolUseFailure` `REPL` command hook runs `command.ts claude` after `format-code`, in one command. The window is the block: `duration_ms` before the hook.
- The mod, at `turn.complete` of the main loop and at `session.end`, after `next`. The mod is outside `format-code`, so `format-code` flushed its deferred calls in `next`. The window starts at the first `repl_` call since the last reconcile. A turn with no block does no work.

Any write in the window counts as the format, also an editor save. The start of the mod window is a module variable, so a lost worker resets it, and that turn logs no format.

### Blob place

The session `objects/` is beside the log, `~/.local/state/agent-changes/<agent>/<session id>/objects/`, and not in the state directory. In the devcontainer, the log tree is a bind mount, so the package on the host reads the blobs of a container session with no `docker exec`. The other option kept the objects in the state directory, and the package read each blob through the container shell.

The git index and the pending calls stay in the state directory, because the hook rewrites them at each call.

On the bind mount, a Bash call that changes a file takes about 2 to 3 ms more, see [research.md](research.md#blobs-on-a-bind-mount). The `find` of the package that reads the logs prunes the `objects` directories.

## Apply_patch

The paths come from the `*** Add File`, `*** Update File`, `*** Delete File`, and `*** Move to` lines. A relative path resolves against `cwd`. A move logs the old path as `D` and the new path as `A`.

`PreToolUse` also snapshots the repos of these paths. At the end, only the named paths are logged, so a write of another process in the same repo does not show as a patch change.

The snapshot gives the lines and the blobs. A named file outside every snapshot repo gets line 1 when it is new, and an empty line otherwise, and no before blob.

## pi and omp

A probe extension logged the events of one bash call and one edit in pi and in omp on 2026-10-14, with pi 1.1.0 and omp 18.8.7. Both send `tool_call` before the tool runs and `tool_result` after it, with the same `toolCallId`. Both give `ctx.sessionManager.getSessionId()` and `ctx.cwd`.

So `pi.ts` holds one `track` for both agents, and each agent passes its `Tools`: `pi.ts` for pi, and [`omp.ts`](../../omp.ts) for omp, which omp loads in place of `pi.ts`.

| Item                     | pi 1.1.0                                       | omp 18.8.7                                                               |
| ------------------------ | ---------------------------------------------- | ------------------------------------------------------------------------ |
| `process.title`          | `pi`                                           | `omp`                                                                    |
| `toolCallId`             | `call_<id>\|fc_<id>`, nested `<parent id>/<n>` | `call_<id>\|fc_<id>` or `call_<id>\|ctc_<id>`                            |
| `edit` input             | `path`, `edits`                                | `input` (a patch), `path`, `paths`                                       |
| `edit` details           | `diff`, `patch`, `firstChangedLine`            | One file: `path`, `op`, `move`, `sourcePath`, `firstChangedLine`, others |
| Multi-file `edit`        | Not possible                                   | `firstChangedLine` and `perFileResults`, one entry per file as above     |
| `write` details          | None                                           | `resolvedPath` only                                                      |
| `ctx.cwd` in `/tmp`      | `/private/tmp/...`                             | `/tmp/...`                                                               |
| `session_start` `reason` | `startup`, `reload`, `new`, `resume`, `fork`   | Not set                                                                  |

The `op` of an omp edit is `create`, `update`, or `delete`. For a move, `path` is the new path and `sourcePath` the old one.

The log directory needs the agent name, which `Tools` gives. `omp.ts` reads the omp edit details with its own `editFiles`, because one edit must give one record, and a second handler cannot change the record of the first. A pi call ID holds `|` and `/`, so `pi.ts` keys its calls in memory by the ID and never uses it as a file name.

| Tool    | Line                                                                                                                                                                                                                     |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `bash`  | `beginCall` at `tool_call` and `endCall` at `tool_result`, as for a Claude Code Bash call. omp does the same for `eval`, and for `resolve`, which applies an `ast_edit` preview when `bash` is off                       |
| `edit`  | `firstChangedLine` of the details. pi has no path in the details, so the input `path` resolves against `ctx.cwd`, with `toolPath`: Unicode spaces as spaces, `@` stripped, `~` expanded, and a `file://` URL as its path |
| `write` | `tool_call` reads the old file into memory. `tool_result` reads the new file, and `changedLine` of `core.ts` gives the first line that differs                                                                           |

For the before blobs, `tool_call` of an `edit` or a `write` reads each file that `path` or `paths` of the input names into memory, and `recordFiles` stores the text of each changed file as its before blob. The file is raw from disk, so the CRLF rule for `originalFile` does not apply.

In pi, a blocked or aborted call gets no `tool_result`, but it gets `tool_execution_end` (pi 1.10.0, `docs/extensions.md`). So `pi.ts` removes the snapshots of a call that is still open at that event. `omp.ts` does not, because it is not checked that omp sends the `tool_result` of an aborted call first.

The write line reads the file after the result, not the `content` input, because omp can format a file after it writes it. A file that did not exist before gets `A` and line 1.
