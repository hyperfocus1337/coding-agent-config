# type-check-code implementation

The reasons for the design of the hook. [`architecture.md`](architecture.md) gives the parts and the steps of a run.

## Why not a mod in Claude Code

The design gave Claude Code a mod on `classic.Stop`. In a live test on 2026-10-19 with Claude Code 2.1.303, the mod loaded but did not run. The debug log said `classic.Stop bypassed by cc-plugin-sec-default (tier user)`, with `cc-plugin-sec-default@builtin seated outermost: the organization is team`.

For a Team organization, that built-in plugin skips each user mod on a `classic.*` event, but not on `tool.call`. The settings hook beneath it still runs. So Claude Code runs `command.ts` from `settings.json`.

## Why a JSON block and not exit code 2

`command.ts` blocks with `{"decision":"block","reason":"<errors>"}` on stdout and exit code 0. Before, it wrote the errors to stderr and exited 2.

Claude Code takes exit code 2 for a hook script that does not exist when stderr holds `No such file or directory`. It then records `Hook script appears to be missing` and lets the stop pass. pyrefly prints that line when the interpreter in its config does not exist, and then still reports type errors. Live tests on 2026-12-24 showed this in 2.1.322, 2.1.337, 2.1.341, and 2.1.358. `Cannot find module` in the errors does not cause it.

Codex handles both forms the same way: `codex-rs/hooks/src/events/stop.rs` of 0.177.4 gives the model the trimmed `reason`, as it does with stderr after exit code 2.

## Why a stop and not each edit

Formatters and lint-prose run after edits. Lint-code and the type checkers run at stop time, so unfinished code does not produce repeated errors after each edit. Type checkers read the whole project, while lint-code checks changed supported files.

At a stop, the hook runs once and gives the model one correction opportunity. `SessionEnd` does not work for this. Its output goes to the terminal as the process stops, so the model never reads it, and the event carries no file path.

## Why a key for content mappers

`--runExternalCode` makes `tsc` run code that the `tsconfig.json` names. A clone brings that file, but not the git config, so the key shows that you trust the repository. The hook does not run the `check` script of `package.json` instead, because a clone brings that script too, and it can do more than check types.

## Why omp.ts in omp

omp does not await `agent_end`. So the message of `pi.ts` was lost when omp settled first: in `omp -p` 18.12.2, also with a check of 217 ms. omp awaits `session_stop`, so `omp.ts` keeps the run, also in `omp -p`. Pi now uses `agent_before_settle` rather than the old `agent_end` adapter.
