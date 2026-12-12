# Switches

The shell functions of [`modes.md`](modes.md) combine the switches below. Each row shows what a session loads when you add only that switch. `--safe-mode` is built into Claude Code, and no function uses it. The functions pass other flags through, so `claude --safe-mode` also gets the `settings-minimal.json` layer.

| Switch                              | Kind         | `settings.json`            | Hooks     | CLAUDE.md and rules | Plugins and skills | MCP servers          | Used by                                                                                |
| ----------------------------------- | ------------ | -------------------------- | --------- | ------------------- | ------------------ | -------------------- | -------------------------------------------------------------------------------------- |
| `--safe-mode`                       | flag         | permissions and model only | no        | no                  | no                 | no                   | none                                                                                   |
| `--setting-sources ''`              | flag         | no                         | mods only | no                  | no                 | yes                  | `claude-vanilla`, `claude-vanilla-minimal`                                             |
| `--strict-mcp-config`               | flag         | yes                        | yes       | yes                 | yes                | no                   | `claude-vanilla`, `claude-vanilla-minimal`                                             |
| `"disableAllHooks": true`           | settings key | yes                        | no        | yes                 | yes                | yes                  | `claude-nohooks`, `claude-nohooks-norules`, `claude-vanilla`, `claude-vanilla-minimal` |
| `CLAUDE_CODE_DISABLE_CLAUDE_MDS=1`  | environment  | yes                        | yes       | no                  | yes                | yes                  | `claude-norules`, `claude-nohooks-norules`, `claude-vanilla`, `claude-vanilla-minimal` |
| `ENABLE_CLAUDEAI_MCP_SERVERS=false` | environment  | yes                        | yes       | yes                 | yes                | no claude.ai servers | all functions except `claude-full`                                                     |

`ENABLE_CLAUDEAI_MCP_SERVERS` has no effect in a cloud session. See [`connectors.md`](connectors.md).

## Vanilla mode

`claude-vanilla` uses three switches:

- `--setting-sources ''` skips user, project, and local settings. Claude Code loads CLAUDE.md, rules, hooks, plugins, and user skills through these sources, so the flag skips them too. Bundled skills still load.
- `--strict-mcp-config` skips MCP servers. Without it, servers from `~/.claude.json` still load.
- `--settings ~/.claude/settings-vanilla.json` is the only settings layer. The file turns off commit and PR attribution, because in this mode no rule or hook stops Claude from adding a `Co-Authored-By` trailer. For the pure Claude Code defaults, remove the `attribution` key. The file also sets `disableAllHooks`, because `--setting-sources ''` does not stop the hooks that run as mods (tested on 2026-11-11).

`claude-vanilla-minimal` uses the same switches, but `jq` merges `settings-vanilla.json` over `settings-minimal.json` into one settings layer. Claude Code keeps only the last `--settings` flag, so two flags would drop the attribution keys. The vanilla file wins on conflicts, so its `"disableAllHooks": true` replaces the `false` in the minimal file. The minimal layer also turns off bundled skills.

Do not use `--bare` for this mode. It reads only `ANTHROPIC_API_KEY` or an `apiKeyHelper`, so an OAuth login fails.

In the devcontainer, `claude-vanilla` does not get `bypassPermissions`, because that value comes from `settings.json`. Claude asks for permission before each action.
