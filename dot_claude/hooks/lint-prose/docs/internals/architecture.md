# lint-prose architecture

The parts of the hook and the order in which they run. [`implementation.md`](implementation.md) gives the reasons for the design.

## Adapters

One core, [`core.ts`](../../core.ts), serves four agents through three adapters:

| Agent       | Adapter                                                                                                                                           | Loaded by                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Claude Code | [`hooks/register.ts`](../../hooks/register.ts), a mod: `tool.call` on Write, Edit, and Bash adds `context` after `next`                           | `CLAUDE_CODE_PLUGIN_DIRS` in `modify_private_settings.json.tmpl`, first in the list       |
| pi          | [`pi.ts`](../../pi.ts): `tool_call` on bash takes the start time, and `tool_result` on write, edit, and bash returns `{ content, isError: true }` | `extensions` in `dot_pi/agent/modify_settings.json`, after `track-session-changes`        |
| omp         | [`omp.ts`](../../omp.ts): the code of `pi.ts`, with `bash` and `eval` as shell tools                                                              | `extensions` in `dot_omp/private_agent/private_config.yml`, after `track-session-changes` |
| Codex       | [`command.ts`](../../command.ts): exit code 2 with the alerts on stderr, exit code 1 with a message for you                                       | `PostToolUse` on `apply_patch` through `dot_codex/hooks/apply-patch.ts`, and on Bash      |

## Steps of a run

After each Write or Edit, and for each file of a shell call, the hook does these steps:

1. It stops when the repository of the file sets `agent-hook.lint-prose.enabled` to `false` in git config. It runs this `git config` only for a prose file that exists outside a temp folder.
2. It runs [`check.sh`](../../../../../dot_config/vale/scripts/check.sh) on the whole file. `check.sh` runs Vale with the shared [`vale.ini`](../../../../../dot_config/vale/vale.ini) in `~/.config/vale/`.
3. It keeps only the alerts on the paragraphs that changed.
4. It gives each new alert to the model. It gives an alert that this session already reported to you only.

## Files

| File                                    | Deployed to `~/.claude/hooks/lint-prose/` | Role                                                                                     |
| --------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------- |
| `core.ts`                               | Yes                                       | Runs Vale, keeps the changed paragraphs, and keeps the record                            |
| `hooks/register.ts`, `hooks/hooks.json` | Yes                                       | Claude Code mod                                                                          |
| `dot_claude-plugin/plugin.json`         | Yes, as `.claude-plugin/plugin.json`      | Plugin manifest                                                                          |
| `pi.ts`                                 | Yes                                       | The pi extension, and the `lint` that `omp.ts` imports                                   |
| `omp.ts`                                | Yes                                       | The omp extension, in place of `pi.ts`: the same `lint`, with `eval` as a shell tool too |
| `command.ts`                            | Yes                                       | Codex command hook                                                                       |
| `io.ts`                                 | Yes                                       | The `Io` and the settings under Node, for `pi.ts` and `command.ts`                       |
| `README.md`, `docs/`, `test/`           | No                                        | Kept in the repo by `.chezmoiignore`                                                     |
