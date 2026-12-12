# Claude CLI

Shell entry points for launch modes and user rule filters:

- [`claude.sh`](claude.sh): Bash and Zsh functions. Source the installed file from your shell configuration:

  ```sh
  . ~/.claude/cli/claude.sh
  ```

- [`launch.sh`](launch.sh): shared Bash launcher for all three shells.
- [Fish functions](../../dot_config/fish/conf.d/claude.fish): loaded automatically from `~/.config/fish/conf.d/claude.fish`.

## Docs

| File                                  | Description                                                                           |
| ------------------------------------- | ------------------------------------------------------------------------------------- |
| [`modes.md`](docs/modes.md)           | The `claude*` shell functions and what each one loads                                 |
| [`rules.md`](docs/rules.md)           | `claude-rules`: a launch mode with a selection of the user rules                      |
| [`switches.md`](docs/switches.md)     | The flag, settings key, or variable behind each mode, and vanilla mode                |
| [`limits.md`](docs/limits.md)         | The sessions that the modes do not reach, and what a mode turns off with the hooks    |
| [`connectors.md`](docs/connectors.md) | The claude.ai connectors: where they are off, and why they stay on in a cloud session |

The Git command publish helper is in [`commands/git/commit/scripts/parallel/`](../commands/git/commit/scripts/parallel/README.md).
