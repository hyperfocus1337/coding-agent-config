# User rule filters

Fish, Bash, and Zsh provide `claude-rules` to select a launch mode and user rules:

```fish
claude-rules --include code,writing
claude-rules --mode claude-nohooks --exclude tools -- --model sonnet
claude-rules --mode claude-full --include code,tools --exclude tools
```

| Argument          | Meaning                                            | Default            |
| ----------------- | -------------------------------------------------- | ------------------ |
| `--mode NAME`     | Any command from the [modes table](modes.md#modes) | `claude`           |
| `--include NAMES` | Load only these user rules                         | All user rules     |
| `--exclude NAMES` | Remove these user rules from the selection         | None               |
| `--`              | Pass the remaining arguments to Claude             | No extra arguments |

Rule lists are comma-separated. Names are relative to `~/.claude/rules/`, with an optional `.md` suffix; use `nested/security` for a nested rule. Unknown names and empty lists stop the launch. If both filters are given, exclude wins. Filters affect only user rules, not project rules or CLAUDE.md files.

The selected mode keeps its settings, hooks, environment variables, and other switches. For example, full mode adds no minimal settings, and no-hooks mode keeps `disableAllHooks`. Modes that disable rules reject filters: `claude-norules`, `claude-nohooks-norules`, `claude-vanilla`, and `claude-vanilla-minimal`. Those modes work without filters.

The two shortcuts still use the default `claude` mode and take normal Claude arguments directly after the list:

```fish
claude-include-rules code,writing --model sonnet
claude-exclude-rules tools
```

The launcher merges `claudeMdExcludes` into the mode's settings for this launch without changing files. Existing exclusions still apply, including exclusions from other settings layers, so an include selection cannot restore a rule excluded elsewhere. `--settings` is rejected when filters are active, because it would replace the selection. An inherited `CLAUDE_CODE_DISABLE_CLAUDE_MDS` is not cleared.

Run the mode and filter tests with `python3 dot_claude/cli/test/test-claude-rules.py`. Tests for shells that are not installed are skipped.
