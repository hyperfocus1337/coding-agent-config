# track-session-changes architecture

The parts of the hook and how they work together. [`implementation.md`](implementation.md) gives the details of each step.

## Adapters

One core, [`core.ts`](../../core.ts), serves four agents through these adapters:

| Agent       | Adapter                                                                                                                                  | Loaded by                                                                          |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Claude Code | [`hooks/register.ts`](../../hooks/register.ts): a mod on `tool.call`, `session.start`, `turn.complete`, `session.end`, and `command.run` | `CLAUDE_CODE_PLUGIN_DIRS` in `dot_claude/modify_private_settings.json.tmpl`        |
| pi          | [`pi.ts`](../../pi.ts): `tool_call`, `tool_result`, `tool_execution_end`, `session_start`, and `registerCommand`                         | `extensions` in `dot_pi/agent/modify_settings.json`                                |
| omp         | [`omp.ts`](../../omp.ts): the `track` of `pi.ts` with the omp tools, which adds a git snapshot around `eval` and `resolve`               | `extensions` in `dot_omp/private_agent/private_config.yml`                         |
| Claude Code | [`command.ts`](../../command.ts): a command hook on `PostToolUse` and `PostToolUseFailure` of `REPL`, `node command.ts claude`           | `dot_claude/modify_private_settings.json.tmpl`, after `format-code` in one command |
| Codex       | [`command.ts`](../../command.ts): a command hook, `node command.ts codex`                                                                | `dot_codex/modify_hooks.json`                                                      |

`core.ts` knows no agent. The file of each agent turns its tool payloads into changes for the core: [`claude.ts`](../../claude.ts) for the Edit, Write, and NotebookEdit results of Claude Code, [`codex.ts`](../../codex.ts) for `apply_patch`, and `pi.ts` and `omp.ts` for pi and omp.

## How it works

A tool that names its files, such as Edit or pi `edit`, gives the path in its input, so the hook needs no snapshot. For Bash and the other tools that name no file, the hook compares the work tree before and after the call. In the former devcontainer, the mod added 17 to 28 ms at the start of a Bash call, 10 to 13 ms at its end, and 5 to 6 ms after an Edit or a Write, see [docs/internals/research.md](research.md).

## Snapshots

Bash names no file, so the hook stores the work tree in a git index before the call. After the call, it logs the files that differ from that index. It snapshots the repo of the working directory and each repo in the repo field of the session log. A Bash call also snapshots the repos of the folders that its command names, see [Settings](../usage/settings.md), and `apply_patch` also snapshots the repos of its files.

The blobs of a snapshot go to the session `objects/`, see [Blobs](../usage/log.md#blobs). The snapshot state is in `~/.cache/track-session-changes/<agent>/<session id>/`:

| Path                        | Content                                                                                                                |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `index/<hash>`              | The git index of one repo, named by the SHA-1 of the repo path                                                         |
| `index/<hash>.<id>.<ms>`    | The copy that a running snapshot works on, made at time `<ms>`                                                         |
| `repos.json`                | The repo of each directory that a call looked up, null outside every repo                                              |
| `calls/<id>.<n>.<ms>.index` | A link to the index of repo n at the start of the call, made at time `<ms>`, removed at the end of the call            |
| `pending/<id>`              | Codex only: the start time and the repo records from `PreToolUse`, removed at the end of the call                      |
| `blobs.git`                 | An empty bare repo. git writes no object outside a repo, so the blobs of a file outside every repo go through this one |

The mod and `pi.ts` keep the snapshot of a call in memory from the start of the call to its end. `command.ts` runs once for each event, so it keeps the snapshot in `pending/`.

For how a snapshot works and how the line comes from the diff, see [docs/internals/implementation.md](implementation.md).

## Files

| File                                                | Deployed to `~/.claude/hooks/track-session-changes/` | Role                                                                                                                                        |
| --------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `core.ts`                                           | Yes                                                  | Snapshots, blobs, the log, and the prune, over an `Io` from the adapter. It knows no agent                                                  |
| `report.ts`                                         | Yes                                                  | The text of `/session-changes`, for the mod and `pi.ts`                                                                                     |
| `claude.ts`                                         | Yes                                                  | The changes of a Claude Code Edit, Write, or NotebookEdit result, with the rebuild of the text before an Edit, for the mod and `command.ts` |
| `codex.ts`                                          | Yes                                                  | The files of a Codex `apply_patch` call, for `command.ts`                                                                                   |
| `hooks/register.ts`                                 | Yes                                                  | Claude Code mod, with the `Io` over `$`                                                                                                     |
| `hooks/hooks.json`, `dot_claude-plugin/plugin.json` | Yes, the second as `.claude-plugin/plugin.json`      | Module list and plugin manifest                                                                                                             |
| `pi.ts`                                             | Yes                                                  | The pi extension, and the `track` that `omp.ts` runs                                                                                        |
| `omp.ts`                                            | Yes                                                  | The omp extension, in place of `pi.ts`                                                                                                      |
| `command.ts`                                        | Yes                                                  | Command hook of Codex, and of Claude Code at the end of a `REPL` block                                                                      |
| `io.ts`                                             | Yes                                                  | The `Io` under Node, for `pi.ts` and `command.ts`                                                                                           |
| `README.md`, `docs/`, `test/`                       | No                                                   | Kept in the repo by `.chezmoiignore`                                                                                                        |
