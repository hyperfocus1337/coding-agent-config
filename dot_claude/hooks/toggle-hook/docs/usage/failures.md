# Failure behavior

- **The mod throws:** Claude Code skips a hook that throws, so the command does nothing.
- **The engine refuses the write:** for example because of an organization policy. The command prints `Not changed:` and the reason.
- **`--repo` outside a git repository:** `git config --local` fails, and the command prints `Not changed:` and changes nothing.
- **git is not on `PATH`:** the list and the status line show no repository state, and `--repo` prints `Not changed:`.
