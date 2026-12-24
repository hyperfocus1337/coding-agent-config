# Settings

## Toggle

Use the standard [`toggle-hook`](../../../toggle-hook/README.md) controls in Claude Code, pi, and omp:

```text
/toggle-hook block-destructive-commands
/toggle-hook --repo block-destructive-commands
/toggle-hook --global block-destructive-commands
```

The first command changes the session state. The flags change persistent repository or global state. Run the same command again to turn the hook back on at that scope. The hook also participates in `all`, completion, the hook list, and the disabled-hook status display.

All adapters read `AGENT_HOOKS_DISABLE` as hook names separated by spaces or commas. They also read `agent-hook.block-destructive-commands.enabled` through `git config --type=bool --get`. A repository value wins over a global value. A session disable wins over both. An unset or invalid value keeps dcg on.

Claude Code and Codex use the hook process directory for the git config read; pi, omp, and Freehand use the session directory. The check does not follow a `cd` or `git -C` inside the command. In Codex and Freehand, set the variable before launch or change the git config in your own terminal, because they have no `/toggle-hook` command.

In a Claude Code cloud session the hook is off. [Codex Cloud](../../../../../templates/bootstrap/codex.sh) respects the existing toggle and defaults to on. [`claude.sh`](../../../../../templates/bootstrap/claude.sh) writes the global key at each session start, see [The destructive command guard is off](../../../../../templates/bootstrap/docs/implementation.md#the-destructive-command-guard-is-off).

**Warning:** Turning this hook off skips all dcg checks, including protection against agent writes to hook toggle keys. It also lets an agent run `git commit --no-verify`, which skips the git guards `block-secret-commits` and `block-commit-attribution`. Prefer `dcg allow-once <code>` for one command. The other guard hooks stay active.

## Configuration

dcg reads `~/.config/dcg/config.toml` and a `.dcg.toml` in the project. This repository tracks the first one as [`dot_config/dcg/config.toml`](../../../../../dot_config/dcg/config.toml). Its [README](../../../../../dot_config/dcg/README.md) explains each enabled pack and why some packs stay disabled. Its [Exceptions](../../../../../dot_config/dcg/README.md#exceptions) section tells you how to allow a blocked command. `dcg explain "<command>"` shows the rule that blocks a command.
