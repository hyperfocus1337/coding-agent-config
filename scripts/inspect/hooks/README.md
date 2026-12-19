# hooks

These scripts run the deployed hooks against real Claude Code sessions and transcripts.

## hooks-e2e

`just hooks-e2e` runs [`hooks-e2e.sh`](hooks-e2e.sh). It starts one real interactive Claude Code session in code mode, with the deployed `~/.claude` settings and hooks, and checks the block-end format of `format-code`:

1. Each call inside a `REPL` block has a `tool_use_id` that starts with `repl_`. Anthropic does not document this prefix, and `format-code` uses it to wait for the block end.
2. An edit after a write in the same block does not fail.
3. The file ends formatted, with the last edit in it.

Run it after a Claude Code upgrade. It takes about 25 s and spends tokens. A failed run keeps its test repository under `~/.cache/hooks-e2e/`, its pty log, and its transcript, and prints their paths.

[`nested-claude.py`](nested-claude.py) drives the session in a pty until the transcript shows `end_turn`. Use it for other end-to-end hook tests too: its docstring lists the arguments, the environment variables, and the dialogs and variables that block a nested session.

## hooks-perf

`just hooks-perf` runs [`hooks-perf.ts`](hooks-perf.ts). It replays the tool calls of the Claude Code transcripts in `~/.claude/projects/` through each TypeScript hook and writes the run times to [`docs/hooks/performance/`](../../../docs/hooks/performance/README.md). It takes hours. `just hooks-perf-render` writes the docs again from the last results in seconds.
