# Code mode

In Claude Code code mode (`CLAUDE_CODE_EXPERIMENTAL_CODE_MODE`), the model writes a block of JavaScript for the `REPL` tool. Each `write()`, `edit()`, or `` $`...` `` in the block reaches the mod as a Write, Edit, or Bash call with a `tool_use_id` that starts with `repl_`. A format between two such calls makes a later `edit()` of the same block fail, because the text that it expects changed. So the mod does not format these calls. [`deferred.ts`](../../deferred.ts) appends each one to `~/.cache/format-code/<session id>/<agent id or main>.jsonl`, and these steps format them:

1. **The end of the block:** the `PostToolUse` and `PostToolUseFailure` command hooks with matcher `REPL` in `modify_private_settings.json.tmpl` run `command.ts`. It formats the calls of the agent of the block, and sends the amend hint as `additionalContext`. The model gets the change notice before it writes its next block.
2. **The end of a turn:** `turn.complete` in the mod formats the calls of the agent of the turn, main loop or subagent. It catches a block that was interrupted or moved to the background, which gets no `PostToolUse`. It does not format the calls of other agents, because a block of another agent, such as a background subagent, can still run.
3. **The end of the session:** `session.end` in the mod formats what is left and removes the folder. A session that does not end, such as a killed one, leaves its folder, and `session.start` removes each empty folder older than one day.

The same command entry then runs [`track-session-changes`](../../../track-session-changes/README.md), which logs the format.

## Measurements

Measured on 2026-11-19 with Claude Code 2.1.328, in interactive sessions in scratch repos:

- The inner calls of a `REPL` block reach the mod as normal `tool.call` events. Their `tool_use_id` starts with `repl_`, which no document names, and no field names the block. A subagent call carries `agentId`.
- With a format after each call, a block that writes a file and then edits it fails at the edit with "File has been modified since read" or "String to replace not found in file".
- The mod gets no event for the `REPL` call itself. The `classic.*` hooks of a user mod do not run: the built-in `cc-plugin-sec-default` bypasses them. Only a settings command hook sees the block: `PreToolUse` before the first inner call, and `PostToolUse` after the last.
- A format in the `PostToolUse` `REPL` command hook works: the model got the `edited_text_file` notice before its next block, and that block's edit passed.

## Options not taken

- **A format at `turn.complete` only:** the settings `Stop` hooks, `lint-code` and `type-check-code`, run before it and see unformatted files.
- **A format at the start of each `turn.step`:** the model gets the change notice one request too late, so the next block works on stale text.
- **A separate settings entry for `track-session-changes`:** settings hooks that match the same event run in parallel, so the log step must follow the format in one command.

## Limits

- The `repl_` prefix is not documented. If it changes, the mod formats each call again, as before code mode.
- An interrupted inner call can end after `turn.complete`. Its file waits for the next block end, turn end, or session end.
- `session.end` gives all hooks 1.5 s, so a long format there can stop halfway.
- A turn that ends with deferred calls formats them after `lint-code` and `type-check-code` ran.
