# Settings

The hook reads these variables at run time, so export them in your shell, or set them in `env` in `settings.json`:

| Variable              | Effect                                                                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `CLAUDE_LINT_DISABLE` | Turns the hook off when its list holds `prose` or `all`. `all` also turns off `lint-code`. Separate the items with spaces or commas. |
| `AGENT_HOOKS_DISABLE` | Turns the hook off when its list holds `lint-prose`. `/toggle-hook` sets it.                                                         |
| `LINT_PROSE_VALE_DIR` | Replaces `~/.config/vale` as the directory of the config and `scripts/check.sh`. The tests set it to `dot_config/vale`.              |

The hook also reads `git config agent-hook.lint-prose.enabled` in the repository of the file. The value `false` turns the hook off in that repository, across sessions. Outside git, or with a value that is not a boolean, the hook stays on.

To turn the hook off for all sessions, run:

```sh
export CLAUDE_LINT_DISABLE="prose"
```

To turn the hook off in a running agent, run `/toggle-hook lint-prose`. See [`toggle-hook`](../../../toggle-hook/README.md).

To turn the hook off in one repository, run `/toggle-hook --repo lint-prose`. In Codex, run `git config agent-hook.lint-prose.enabled false` in your own terminal. The dcg pack `local.agent_hook` blocks an agent command that writes this key.
