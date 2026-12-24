# format-code architecture

The parts of the hook and the order in which they run. [`implementation.md`](implementation.md) gives the design of the Bash sweep and the events.

## Adapters

One core, [`core.ts`](../../core.ts), serves four agents through three adapters. A mod is a Claude Code hook module that runs in the Claude Code process, and a command hook is a program that the agent starts for each call.

| Agent       | Adapter                                                                                                                                                                                                                          | Loaded by                                                                                                               |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Claude Code | [`hooks/register.ts`](../../hooks/register.ts), a mod: `tool.call` on Write, Edit, and Bash formats after `next`. In code mode, also [`command.ts`](../../command.ts) after a `REPL` block, see [Code mode](code-mode.md)        | `CLAUDE_CODE_PLUGIN_DIRS`, and `PostToolUse` and `PostToolUseFailure` on `REPL`, in `modify_private_settings.json.tmpl` |
| pi          | [`pi.ts`](../../pi.ts): `tool_result` on write, edit, and bash                                                                                                                                                                   | `extensions` in `dot_pi/agent/modify_settings.json`                                                                     |
| omp         | [`omp.ts`](../../omp.ts), in place of `pi.ts`: the calls of `pi.ts` with the path rules of omp, and `tool_result` on an omp edit of more than one file, an `ast_edit` that the omp command or tool `resolve` applies, and `eval` | `extensions` in `dot_omp/private_agent/private_config.yml`                                                              |
| Codex       | [`command.ts`](../../command.ts), a command hook: the amend hint as `hookSpecificOutput` JSON on stdout                                                                                                                          | `PostToolUse` on Bash, and on `apply_patch` through `dot_codex/hooks/apply-patch.ts`                                    |

The git pre-commit hook [`format-staged-files`](../../../../../dot_config/git/hooks/format-staged-files/README.md) also runs `command.ts`, once for each commit. It names all staged files in `tool_input.file_paths`, a field that no agent payload has.

## Steps of a run

1. The hook stops when `AGENT_HOOKS_DISABLE` names `format-code`.
2. It finds the files to format, as [Files](../usage/files.md) tells. It resolves each path against the session folder and removes `.` and `..` segments, so each file counts once.
3. It skips each file whose formatter `AGENT_HOOKS_DISABLE` names as `format-code.<key>`.
4. For each file, it reads `agent-hook.format-code.enabled` and the key of the formatter with `git config --type=bool --get`, in the folder of the file. It skips the file when either key is `false`. It runs git once for each folder and key, and only for a file that passed the checks before.
5. When the call is a Bash command that commits, it keeps the text of each file.
6. It runs each formatter on its files. oxfmt and Emacs take all their files in one run. terraform fmt, shfmt, ruff, and gofmt take one file for each run, in the folder of the file. Each run stops after 10 s, oxfmt after 20 s.
7. When it kept the text in step 5, it sends the amend hint for each file that a formatter changed and that the last commit holds with the text from before the run.

## Add a formatter

To add a formatter, add a module to [`formatters/`](../../formatters), add it to `FORMATTERS` in [`core.ts`](../../core.ts), and add its key to `PARTS` in [`toggle-hook/core.ts`](../../../toggle-hook/core.ts). The core takes the extensions of a Bash command from the modules. The toggle-hook test fails when the keys differ.

## One hook for all formatters

The hook started as `format-terraform`, a copy of the design of `format-org-tables`. On 2026-11-08, the separate hooks `format-oxfmt` and `format-org-tables` became formatters of this hook, because all three found the files of a call with the same sweep. So one sweep serves each Bash call, and a new formatter is one module in `formatters/`, not a new folder with its own adapters and test. [`docs/hooks/decisions.md`](../../../../../docs/hooks/decisions.md#format-code-holds-all-formatters) gives the decision, and [one module for each tool](../../../../../docs/hooks/decisions.md#one-module-for-each-tool-in-lint-code-and-format-code) tells why each formatter has its own module. No official hook does this job, see [`docs/internals/research.md`](research.md#other-hooks).

## One run, or one run for each file

A formatter module returns its runs for the files of a call. oxfmt and Emacs take all files in one run, because a run of Emacs takes about 1.4 s to start. terraform fmt, shfmt, ruff, and gofmt take one file for each run, through `eachFile` in [`formatters/each-file.ts`](../../formatters/each-file.ts): when one file does not parse, `terraform fmt` exits 2 and does not format the files after it. A `terraform fmt` run takes about 15 ms, and a shfmt run about 1 ms, see [`docs/internals/research.md`](research.md#run-time).

## Files

| File                                                                   | Role                                                                     |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| [`core.ts`](../../core.ts)                                             | Finds the files and runs the formatters. No Node imports.                |
| [`formatters/`](../../formatters)                                      | One module for each formatter: its extensions, key, and runs             |
| [`sweep.ts`](../../sweep.ts)                                           | The files of a Bash call                                                 |
| [`io.ts`](../../io.ts)                                                 | The file and process functions of the core under Node                    |
| [`command.ts`](../../command.ts)                                       | The command hook for Codex, `format-staged-files`, and a REPL block end  |
| [`deferred.ts`](../../deferred.ts)                                     | The calls of a code mode REPL block, formatted at the end of the block   |
| [`pi.ts`](../../pi.ts)                                                 | The pi extension, and the code that `omp.ts` shares with it              |
| [`omp.ts`](../../omp.ts)                                               | The omp extension: the calls of `pi.ts`, and the calls that only omp has |
| [`hooks/register.ts`](../../hooks/register.ts), `hooks/hooks.json`     | The Claude Code mod                                                      |
| [`dot_claude-plugin/plugin.json`](../../dot_claude-plugin/plugin.json) | The plugin manifest, deployed as `.claude-plugin/plugin.json`            |
