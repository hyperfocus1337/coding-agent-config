# toggle-hook architecture

## Adapters

| Agent       | Adapter                                                                                                                                                | Loaded by                                                                                          |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Claude Code | [`hooks/register.ts`](../../hooks/register.ts), a mod: `$.command.register`, a `command.run` hook, and a `prompt.autocomplete` hook for completion     | `CLAUDE_CODE_PLUGIN_DIRS` in `modify_private_settings.json.tmpl`                                   |
| pi and omp  | [`pi.ts`](../../pi.ts): `registerCommand`, with completion of `--repo`, `--global`, and the hook names                                                 | `extensions` in `dot_pi/agent/modify_settings.json` and `dot_omp/private_agent/private_config.yml` |
| Codex       | None. Codex has no extension commands, so set the variable at launch, `AGENT_HOOKS_DISABLE=lint-prose codex`, or run `git config` in your own terminal | Not applicable                                                                                     |

## How each part reads and writes the state

The mod changes the variable with `$.env.set`, and runs git with `$.process.run`. `pi.ts` changes `process.env`, and runs git with `spawnSync`. The other mods read the variable with `$.env.get`, and the other extensions and `command.ts` read it through `io.ts`. Each hook reads the git config through the process function of its own `Io`. [`docs/hooks/decisions.md`](../../../../../docs/hooks/decisions.md#advisory-hooks-also-turn-off-per-repository-through-git-config) gives the reasons for the repository scope.

| File                                    | Deployed to `~/.claude/hooks/toggle-hook/` | Role                                                                                                      |
| --------------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| `core.ts`                               | Yes                                        | The hook list, the command logic, the git config reads and writes through a git function, the status text |
| `hooks/register.ts`, `hooks/hooks.json` | Yes                                        | Claude Code mod                                                                                           |
| `dot_claude-plugin/plugin.json`         | Yes, as `.claude-plugin/plugin.json`       | Plugin manifest                                                                                           |
| `pi.ts`                                 | Yes                                        | pi and omp extension                                                                                      |
| `README.md`, `docs/`, `test/`           | No                                         | Kept in the repo by `.chezmoiignore`                                                                      |

## Why the model cannot use the command

The model sees no output from this hook, because the model cannot run the command. Only you can. Tests on 2026-10-19 with Claude Code 2.1.303, pi 1.3.0, and omp 18.12.2 showed this:

- In Claude Code, the Skill tool refuses the command as a built-in CLI command.
- pi and omp give the model no tool that runs a command.
- The omp `eval` tool can change `process.env` in its own context, but the extensions do not see that change.

A Bash call cannot change the environment of the agent. The model can read the variable, and can set it for one command, but a hook that the agent runs does not see that value.

A Bash call can run `git config`, so the dcg pack [`local.agent_hook`](../../../../../dot_config/dcg/packs/agent-hook.yaml) blocks an agent command that writes an `agent-hook.*` key. A command that reads a key passes. The pack does not catch a write that does not name the key, such as an edit of `.git/config` or a key in a shell variable. See [`dot_config/dcg/README.md`](../../../../../dot_config/dcg/README.md#custom-packs).
