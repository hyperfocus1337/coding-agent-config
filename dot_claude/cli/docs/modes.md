# Launch modes

[`claude.sh`](../claude.sh) and [`dot_config/fish/conf.d/claude.fish`](../../../dot_config/fish/conf.d/claude.fish) define shell functions that start Claude Code through the shared Bash launcher, `~/.claude/cli/launch.sh`. Fish loads the functions from `~/.config/fish/conf.d/claude.fish` with no further step. For bash or zsh, add this line to `~/.bashrc` or `~/.zshrc`:

```sh
. ~/.claude/cli/claude.sh
```

## Modes

The table lists the functions from the most setup to the least.

| Command                  | `settings.json` | `settings-minimal.json` | Hooks | CLAUDE.md and rules | Plugins and skills | MCP servers |
| ------------------------ | --------------- | ----------------------- | ----- | ------------------- | ------------------ | ----------- |
| `claude`                 | yes             | yes                     | yes   | yes                 | yes                | yes         |
| `claude-full`            | yes             | no                      | yes   | yes                 | yes                | yes         |
| `claude-nohooks`         | yes             | yes                     | no    | yes                 | yes                | yes         |
| `claude-norules`         | yes             | yes                     | yes   | no                  | yes                | yes         |
| `claude-nohooks-norules` | yes             | yes                     | no    | no                  | yes                | yes         |
| `claude-vanilla`         | no              | no                      | no    | no                  | no                 | no          |
| `claude-vanilla-minimal` | no              | yes                     | no    | no                  | no                 | no          |

- `claude` adds `settings-minimal.json` as a `--settings` layer on top of `settings.json`. The minimal file holds the denied tools and the `disable*` keys that [`docs/research/context/disabled-tools.md`](../../../docs/research/context/disabled-tools.md) explains. Use it for daily work.
- `claude-full` starts without the minimal layer, so all features are available.
- `claude-nohooks` is `claude` plus `disableAllHooks`: `jq` adds the key to `settings-minimal.json` and passes the result as inline JSON. This also turns off the status line.
- `claude-norules` is `claude` plus `CLAUDE_CODE_DISABLE_CLAUDE_MDS=1`. The variable skips every CLAUDE.md file and every `.claude/rules/` directory, at user and project scope. Hooks still run.
- `claude-nohooks-norules` is `claude-nohooks` plus `CLAUDE_CODE_DISABLE_CLAUDE_MDS=1`.
- `claude-vanilla` is stock Claude Code with OAuth login. Use it to find out if a problem comes from this setup or from Claude Code itself. See [Vanilla mode](switches.md#vanilla-mode).
- `claude-vanilla-minimal` is `claude-vanilla` plus the `settings-minimal.json` layer. Compare it with `claude-vanilla` to find out if a problem comes from the minimal layer.

All modes use `~/.claude`, so they share history, sessions, memory, and login. A deny rule cannot be removed by a later settings file, so the minimal file is a layer on top of the full file and not the other way round. See [`docs/research/context/alternative-settings.md`](../../../docs/research/context/alternative-settings.md).

To start a mode with a selection of the user rules, see [`rules.md`](rules.md). For the flag, settings key, or variable behind each column, see [`switches.md`](switches.md). For the sessions that these modes do not reach, see [`limits.md`](limits.md) and [`connectors.md`](connectors.md).
