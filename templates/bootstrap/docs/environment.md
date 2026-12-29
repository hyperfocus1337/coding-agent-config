# Cloud environment

Use the [setup guide](../README.md) to install the bootstrap. Both platforms use the same CLI tools and skill bundles. The platform determines when updates arrive and which settings apply.

## Platform comparison

| Feature                   | Codex Cloud in ChatGPT                                | Claude Code                                         |
| ------------------------- | ----------------------------------------------------- | --------------------------------------------------- |
| Source                    | Selected revision in `/workspace/coding-agent-config` | Separate clone of `main` in `~/coding-agent-config` |
| Updates                   | Refresh the checkout, rerun setup, and publish        | The startup hook refreshes the clone each session   |
| Instructions              | Generated `~/.codex/AGENTS.md`                        | `~/.claude/CLAUDE.md` and rules                     |
| Claude commands           | On demand through `$claude-command`                   | Native slash commands                               |
| Destructive command guard | On by default, respects existing settings             | Off globally at session start                       |
| Context7                  | No registration by the bootstrap                      | Registered at user scope                            |

## Installed tools

The [tool manifest](../tools/mise.toml) pins the versions. The scripts link executables into `~/.local/bin` so you can use them from any project.

| Task                                   | Tools                                                                                 |
| -------------------------------------- | ------------------------------------------------------------------------------------- |
| Run scripts and manage packages        | Node.js, pnpm, uv, just                                                               |
| Format code                            | ruff, shfmt, terraform, oxfmt                                                         |
| Lint code and prose                    | ShellCheck, oxlint, rumdl, tflint, typos, yamllint, ansible-lint, Vale                |
| Check types                            | pyrefly, pyright, tsc                                                                 |
| Search and process data                | fd, ast-grep, yq, Miller (`mlr`), HTTPie (`http`), csvkit, moreutils (`sponge`, `ts`) |
| Apply configuration and check commands | chezmoi, dcg, git, betterleaks, varlock                                               |

## Skills and configuration

Both platforms load [repository skills](../../../dot_claude/skills/) and the [APM skill bundles](../../../apm.yml) from `~/.claude/skills`. Codex discovers them through `~/.agents/skills`.

- **Codex Cloud** installs selected files for instructions, hooks, skills, commands, dcg, Vale, and varlock. It keeps the environment's `~/.codex/config.toml`. To run a Claude command, try `$claude-command /git:changelog week`. See [how the adapter works](../../../docs/agents/codex.md#claude-commands-in-codex).
- **Claude Code** applies the [full cloud configuration](implementation.md#config). The repository's `minimal` and `full` profiles change the project settings. Both install the same tools and skills.

## Hooks and permissions

Both platforms have hooks for formatting, linting, and type checks. In Codex, review the [hook trust settings](../../../docs/agents/codex.md#trust) if a hook fails to run.

In Claude Code cloud sessions, the [destructive command guard](implementation.md#the-destructive-command-guard-is-off) skips checks on commands such as `git push --force` and `git reset --hard`. Other hooks stay enabled. To turn the guard on for the current session, run `/toggle-hook --global block-destructive-commands`. The next bootstrap turns it off again. Repository overrides take precedence.

The block on env files does not work in Claude Code cloud sessions: the guard is off, and the `Read` deny rules arrive [after Claude Code builds its permissions](implementation.md#the-hook). Set secrets in the environment settings of the platform, and do not write them to an env file there.

## MCP servers and secrets

Claude Code registers Context7 even without a key. Set `CONTEXT7_API_KEY` in the environment to authenticate. The [header helper](implementation.md#the-context7-mcp-server) reads it when Claude Code connects.

For a project server, use the `install-mcp` skill and set the variables in the [server catalog](../../../docs/scope/mcp-servers.md). See [MCP setup for the web](../../../docs/mcp/enabling/web.md) for platform settings.

## Limitations and optional components

- **Language servers.** Neither script configures a language server. [Claude Code cloud sessions do not start plugin language servers](research.md#why-the-bootstrap-omits-language-servers). Use `rg` or `ast-grep` to find references, `pyright` for Python, and `tsc` for TypeScript.
- **Claude Code startup.** The bootstrap skips the status line, [marketplace plugins](../../../dot_claude/skills/install-plugins/assets/plugins.json), standalone vendor skills, and Playwright browser downloads to keep the startup hook short.

To add user-scope Claude plugins and the Playwright CLI after startup, run the [extension installer](../../../scripts/extensions/install.sh) in a Claude Code cloud session. It also reapplies the configuration and refreshes APM skills. Install [project skills](../../../docs/scope/skills.md) separately in the target repository.

```bash
~/coding-agent-config/scripts/extensions/install.sh
```
