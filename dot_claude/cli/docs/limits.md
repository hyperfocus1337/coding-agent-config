# Limits

The limits of the launch modes in [`modes.md`](modes.md).

- Only shells that load these functions get these modes. The IDE extension, the desktop app, and scripts that start `claude` run in full mode.
- A cloud session does not start through these functions. It reads the settings that the repository commits in `.claude/settings.json`. With the `minimal` profile, the [`install-bootstrap`](../../skills/install-bootstrap/SKILL.md) skill merges `settings-minimal.json` into that file, so the cloud session gets the denied tools and the `disable*` keys. The claude.ai connectors are the exception: they stay on. See [`connectors.md`](connectors.md).
- Without rule filters, a supplied `--settings` replaces the mode's settings layer. If repeated, the last value wins. The launcher passes one `--settings` flag to Claude.
- `claude-nohooks`, `claude-nohooks-norules`, `claude-vanilla`, and `claude-vanilla-minimal` also turn off the guardrail hooks, such as `block-destructive-commands` and `enforce-cli-tools`. This includes the hooks that run as mods (tested on 2026-10-19). The git guards `block-secret-commits` and `block-commit-attribution` still run, because git runs them on each commit. For full mode without hooks, run `claude-full --settings '{"disableAllHooks": true}'`.
- All modes except `claude-full` turn off the claude.ai connectors, but only in a local terminal session. See [`connectors.md`](connectors.md).
