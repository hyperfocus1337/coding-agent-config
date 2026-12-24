# enforce-cli-tools architecture

The parts of the hook. [`implementation.md`](implementation.md) tells how the matcher reads the line and the reasons for the design.

## Adapters

One matcher, [`core.ts`](../../core.ts), serves four agents through three adapters:

| Agent       | Adapter                                                                                                   | Loaded by                                                                                          |
| ----------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Claude Code | [`hooks/register.ts`](../../hooks/register.ts), a mod: `tool.call` on Bash and Monitor returns `{ deny }` | `CLAUDE_CODE_PLUGIN_DIRS` in `modify_private_settings.json.tmpl`                                   |
| pi and omp  | [`pi.ts`](../../pi.ts): `tool_call` on bash returns `{ block, reason }`                                   | `extensions` in `dot_pi/agent/modify_settings.json` and `dot_omp/private_agent/private_config.yml` |
| Codex       | [`command.ts`](../../command.ts): exit code 2 with the message on stderr                                  | `PreToolUse` in `dot_codex/modify_hooks.json`                                                      |

[`docs/hooks/`](../../../../../docs/hooks/README.md) gives the design behind this layout.

## Files

| File                                    | Deployed to `~/.claude/hooks/enforce-cli-tools/` | Role                                                                                     |
| --------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| `core.ts`                               | Yes                                              | Matcher and block message. No I/O.                                                       |
| `hooks/register.ts`, `hooks/hooks.json` | Yes                                              | Claude Code mod                                                                          |
| `dot_claude-plugin/plugin.json`         | Yes, as `.claude-plugin/plugin.json`             | Plugin manifest                                                                          |
| `pi.ts`                                 | Yes                                              | pi and omp extension                                                                     |
| `command.ts`                            | Yes                                              | Codex command hook                                                                       |
| `io.ts`                                 | Yes                                              | Node reads of `rules`, the allowlist file and the variable, for `pi.ts` and `command.ts` |
| `rules`                                 | Yes                                              | The rules table                                                                          |
| `README.md`, `docs/`, `test/`           | No                                               | Kept in the repo by `.chezmoiignore`                                                     |
