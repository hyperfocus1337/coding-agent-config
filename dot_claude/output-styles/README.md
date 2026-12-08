# Output styles

An output style changes how Claude writes for a whole session. Only one style is active at a time. The `/answer:*` commands change one answer and stack on top of the active style.

| Style     | File                       | Use it when                                                        | Mirrors             |
| --------- | -------------------------- | ------------------------------------------------------------------ | ------------------- |
| `ELI5`    | [`eli5.md`](eli5.md)       | You are tired and want plain words and short answers.              | `/answer:simply`    |
| `Brief`   | [`brief.md`](brief.md)     | You check a long task between other work and want only the result. | `/answer:concisely` |
| `Runbook` | [`runbook.md`](runbook.md) | You do a setup, a migration, or a recovery by hand.                | `/answer:stepwise`  |
| `Sourced` | [`sourced.md`](sourced.md) | You act on answers without checking them: an incident or an audit. | `/answer:sourced`   |

`Brief`, `Runbook`, and `Sourced` copy the bullets of their command, so change both together. `ELI5` also cuts content, and `simply` keeps every fact.

## Select a style

- `/output-style <style>` switches the style. Without an argument, it lists the styles. It needs Claude Code v2.1.269 or later.
- `/config` has a menu to select the style.
- `"outputStyle": "Brief"` in a settings file sets a default. The value is case-sensitive.

Restart Claude Code after you add or edit a style. Every style sets `keep-coding-instructions: true`, which keeps the built-in coding instructions.

This README stays out of `~/.claude/output-styles/` through `.chezmoiignore`, because Claude Code loads every `.md` file there as a style. Built-in names (`Default`, `Proactive`, `Concise`, `Explanatory`, `Learning`) are taken, so do not reuse them.

## Sources

- [Claude Code docs, output styles](https://code.claude.com/docs/en/output-styles)
