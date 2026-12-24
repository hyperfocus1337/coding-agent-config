# type-check-code implementation

The reasons for the design of the hook. [`architecture.md`](architecture.md) gives the parts and the steps of a run.

## Why not a mod in Claude Code

The design gave Claude Code a mod on `classic.Stop`. In a live test on 2026-10-19 with Claude Code 2.1.303, the mod loaded but did not run. The debug log said `classic.Stop bypassed by cc-plugin-sec-default (tier user)`, with `cc-plugin-sec-default@builtin seated outermost: the organization is team`.

For a Team organization, that built-in plugin skips each user mod on a `classic.*` event, but not on `tool.call`. The settings hook beneath it still runs. So Claude Code runs `command.ts` from `settings.json`.

## Why a stop and not each edit

Formatters and lint-prose run after edits. Lint-code and the type checkers run at stop time, so unfinished code does not produce repeated errors after each edit. Type checkers read the whole project, while lint-code checks changed supported files.

At a stop, the hook runs once and gives the model one correction opportunity. `SessionEnd` does not work for this. Its output goes to the terminal as the process stops, so the model never reads it, and the event carries no file path.

## Why omp.ts in omp

omp does not await `agent_end`. So the message of `pi.ts` was lost when omp settled first: in `omp -p` 18.12.2, also with a check of 217 ms. omp awaits `session_stop`, so `omp.ts` keeps the run, also in `omp -p`. Pi now uses `agent_before_settle` rather than the old `agent_end` adapter.
