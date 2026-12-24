# type-check-code architecture

The parts of the hook and the order in which they run. [`implementation.md`](implementation.md) gives the reasons for the design.

## Adapters

One core, [`core.ts`](../../core.ts), serves four agents through three adapters. An adapter is the small file that connects the core to the hook API of one agent.

| Agent                 | Adapter                                                                                                                            | Loaded by                                                                                  |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| pi                    | [`pi.ts`](../../pi.ts): `agent_before_settle` appends findings and requests one shared correction run                              | `extensions` in `dot_pi/agent/modify_settings.json`                                        |
| omp                   | [`omp.ts`](../../omp.ts): `session_stop` returns `{ continue: true, additionalContext }` with the errors, which runs one more turn | `extensions` in `dot_omp/private_agent/private_config.yml`                                 |
| Claude Code and Codex | [`command.ts`](../../command.ts): `decision: "block"` with the errors as `reason`                                                  | `Stop` in `dot_claude/modify_private_settings.json.tmpl` and `dot_codex/modify_hooks.json` |

## Checkers

Each checker is one module in [`checkers/`](../../checkers), listed in `CHECKERS` in [`core.ts`](../../core.ts). The [README](../../README.md) tells when each checker starts.

## Steps of a run

1. The adapter applies the [loop guard](#the-loop-guard). In pi and omp, the adapter also does nothing when you stopped the run or the run failed.
2. The core does nothing when `AGENT_HOOKS_DISABLE` names `type-check-code`.
3. `git rev-parse --show-toplevel` finds the repository root. The session folder can be a subdirectory.
4. The core does nothing when the repository sets `agent-hook.type-check-code.enabled` to `false` in git config.
5. `git diff --name-only HEAD` plus the untracked files, without deleted files, gives the changed-file list. Before the first commit, only the untracked files count.
6. For each checker, in parallel: if the list holds a file of the checker and no toggle turns the checker off, its commands run at the root, one for each project and at most 4 at once. `tsc` has one [project](../checkers/tsc.md#projects) for each nearest `tsconfig.json`, `go vet` has one [module](../checkers/go-vet.md#modules) for each nearest `go.mod`, and `pyrefly` has one project for the repository. The changed-file list covers the whole repository, and from a subdirectory, a checker would see only that subdirectory.
7. The output of each command that exits with a code other than 0 goes to the model, `tsc` first, with one advice line for each checker.

## The loop guard

A check that the model cannot fix must not block every stop after it. Claude Code and Codex set `stop_hook_active` to `true` in a stop that follows a block, and `command.ts` then lets the stop pass.

Pi has no `stop_hook_active`. Each `pi.ts` handler checks once per activity, even when its check passes. It appends findings to the existing boundary entries and requests a continuation. The lint and type-check findings therefore reach one correction run together.

Further boundaries skip checking until `agent_settled` resets the flag. Aborted or failed activities start no correction run.

omp sets `stop_hook_active` on the stop after a `session_stop` continuation, and `omp.ts` then lets the stop pass. omp also allows at most 8 continuations. `omp.ts` starts no turn when you stopped the run or the run failed. omp 19.6.1 reads a `session_stop` result only when `continue` is `true`, and waits at most 30 s for the handler.

One automatic correction does not guarantee a pass. The model must rerun the relevant checks during the correction and report the remaining failures.

## Files

| File                          | Deployed to `~/.claude/hooks/type-check-code/` | Role                                                                       |
| ----------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------- |
| `core.ts`                     | Yes                                            | Finds the changed files and runs each checker that they start              |
| `checkers/`                   | Yes                                            | One module for each checker: its extensions, commands, and advice          |
| `pi.ts`                       | Yes                                            | The pi extension                                                           |
| `omp.ts`                      | Yes                                            | The omp extension, in place of `pi.ts`                                     |
| `command.ts`                  | Yes                                            | Claude Code and Codex command hook                                         |
| `io.ts`                       | Yes                                            | The `Io` under Node, with the 50 s limit for one check, for the 3 adapters |
| `README.md`, `docs/`, `test/` | No                                             | Kept in the repo by `.chezmoiignore`                                       |
