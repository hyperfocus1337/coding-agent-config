# lint-code architecture

The parts of the hook. [`implementation.md`](implementation.md) gives the design of the file selection, the correction, and the failures.

## Adapters

| Agent                 | Adapter                                                                                     | Loaded by                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Pi                    | `pi.ts`: `agent_before_settle` for correction, `agent_settled` for final verification       | `dot_pi/agent/modify_settings.json`                                              |
| omp                   | `omp.ts`: `session_stop`, report-only when `stop_hook_active` is true, which omp drops      | `dot_omp/private_agent/private_config.yml`                                       |
| Claude Code and Codex | `command.ts`: `Stop`, `decision: "block"` for correction, `systemMessage` for final reports | `dot_claude/modify_private_settings.json.tmpl` and `dot_codex/modify_hooks.json` |

## Files and boundaries

`core.ts` selects files, routes each file to a linter by its extension or shebang, runs the linter, and collects coverage notices. `io.ts` supplies file reads and process execution. `command.ts`, `pi.ts`, and `omp.ts` handle agent boundaries. `repository.ts` is the noninteractive full-repository entry point, and with `--changed` it checks the files that the stop hook selects. The core has no Node imports.

Each module in `linters/` holds one linter: its `CLAUDE_LINT_DISABLE` key, its extensions, how it builds its command and finds its configuration, and the output that means it could not check the file. `linters/yaml.ts` holds both yamllint and ansible-lint, because each YAML file goes to exactly one of them. `linters/find-config.ts` holds the configuration search that the YAML and Terraform modules share. The modules import only types from `core.ts`, except `linters/shellcheck.ts`. It imports `shebangOf` and calls it only inside a function, so the import cycle does no harm at run time.

`linters/typos.ts` is not in `LINTERS`, because it has no extensions: `core.ts` gives it every selected file after the linters ran, and its findings go in the same correction request as the lint errors. It runs `git diff` for each file with a finding and keeps the findings on lines that differ from HEAD, except in the full check. `TOOLS` in `core.ts` holds the programs of the linters, `doc-refs`, and `typos`, which are the repo keys.

`linters/doc-refs.ts` is also not in `LINTERS`, because it reads the whole repository with `git grep` and not one file at a time. A second `git grep` with `--untracked` adds the untracked files, because that option leaves out a tracked file that `.gitignore` matches. Its findings go with the lint errors. It stops before the `git grep` when no document in a `docs/` folder changed.

To add a linter, add a module and add it to `LINTERS` in `core.ts`. User documentation for a linter goes in `docs/linters/`.

The configuration files deploy under `~/.claude/hooks/lint-code/config/`, with chezmoi's `dot_` prefix changed to a leading dot. Source-tree execution also accepts the `dot_` names, and `spelling.toml.tmpl` for `spelling.toml`. That file is a template because its header names its source path, which the model needs to add a word from another repository. README files, docs, and tests stay in the repository.
