# Settings

| Setting                                           | Effect                                                                                                                                          |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `AGENT_HOOKS_DISABLE`                             | A list of the hooks and tools that are off, separated by spaces or commas. `format-code` turns off the hook, `format-code.<key>` one formatter. |
| `git config agent-hook.format-code.enabled false` | Turns the hook off in one repository, across sessions.                                                                                          |
| `git config agent-hook.format-code.<key> false`   | Turns off one formatter in one repository, by the key in the [formatter table](../../README.md). The other formatters still run.                |
| `TMPDIR`                                          | The hook skips the files under this folder.                                                                                                     |

[`docs/formatters/oxfmt.md`](../formatters/oxfmt.md#settings) gives the config files and ignore files of oxfmt.

To turn the hook or one formatter off until you quit, run [`/toggle-hook format-code`](../../../toggle-hook/README.md) or `/toggle-hook format-code.oxfmt` in Claude Code, pi, or omp. Codex has no command, so set the variable when you start it:

```sh
AGENT_HOOKS_DISABLE=format-code.oxfmt codex
```

To turn off the hook or one formatter in one repository, run `/toggle-hook --repo format-code` or `/toggle-hook --repo format-code.shfmt`. In Codex, run the `git config` command of the table in your own terminal. A value that is not a boolean, such as `banana`, keeps the formatter on. The dcg pack `local.agent_hook` blocks an agent command that writes the key.

To turn the hook off for good in one agent, remove it from the setting in the "Loaded by" column of the [adapter table](../internals/architecture.md#adapters). In Codex, remove the two `format-code` entries in `dot_codex/modify_hooks.json`, one for Bash and one for `apply_patch`. `format-staged-files` removes `AGENT_HOOKS_DISABLE` before it runs the formatters, so the pre-commit run still formats. The git config keys still apply in the pre-commit run, because the hook reads them itself.
