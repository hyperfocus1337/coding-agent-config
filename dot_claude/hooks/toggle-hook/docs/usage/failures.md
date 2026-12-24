# Failure behavior

- **The mod throws:** Claude Code skips a hook that throws, so the command does nothing.
- **The engine refuses the write:** for example because of an organization policy. The command prints `Not changed:` and the reason.
- **`--repo` outside a git repository:** `git config --local` fails, and the command prints `Not changed:` and changes nothing.
- **A write fails part way in `--repo all` or `--global all`:** for example because another process locks the config file. The command stops and prints `Not changed:` with the name that failed. The hooks before that name keep their new state, and the status line shows it.
- **Another git config value still wins after the write:** for example a key of the worktree, or an include that comes after the key in `~/.gitconfig`. The command prints `Not changed: another git config value still decides <hook>.` The written value stays in the file.
- **A value is not a boolean:** the hook stays on. `--global` ignores that value and starts from the other global values.
- **git is not on `PATH`:** the list and the status line show no git config state, and `--repo` and `--global` print `Not changed:`.
