# claude.ai connectors

A claude.ai connector is an MCP server that you connect to your claude.ai account, such as Figma or Google Drive. Each connector adds its tool list and its instructions to the context of a session. This setup turns the connectors off by default, with the two switches below. They work in a local terminal session only.

| Session                                   | How the connectors arrive               | State                    |
| ----------------------------------------- | --------------------------------------- | ------------------------ |
| Local, all functions except `claude-full` | Claude Code fetches them from claude.ai | Off                      |
| Local, `claude-full`                      | Claude Code fetches them from claude.ai | On                       |
| Cloud (claude.ai/code, Android)           | The cloud host passes them in           | On, neither switch works |
| Desktop app, local and SSH sessions       | The desktop app delivers them           | On, neither switch works |

## Local sessions

Two switches stop the fetch, and each mode except `claude-full` has both:

- **`ENABLE_CLAUDEAI_MCP_SERVERS=false`.** The launcher sets this variable. `claude-full` removes it, because a `claude-full` started from a `claude` session inherits it.
- **`"disableClaudeAiConnectors": true`.** `settings-minimal.json` holds this key. See [`disabled-tools.md`](../../../docs/research/context/disabled-tools.md).

## Cloud sessions

Neither switch works in a cloud session. The [MCP documentation](https://code.claude.com/docs/en/mcp#disable-claude-ai-connectors) says: "Connectors a cloud host delivers stay on when you set `disableClaudeAiConnectors`." The key stops only the connectors that Claude Code fetches itself.

A cloud session of 2026-12-12 (Claude Code 2.1.346) showed the mechanism. The launcher started Claude Code with `--mcp-config`, and that file listed each connector as an HTTP MCP server on the proxy URL of the session. The repository had `"disableClaudeAiConnectors": true` in `.claude/settings.json`, and the Figma, Google Drive, Mobbin, and Claude Docs connectors loaded all the same. The key does no harm there, so the [`install-bootstrap`](../../skills/install-bootstrap/SKILL.md) skill still merges it with the rest of `settings-minimal.json`.

To remove a connector from cloud sessions, you have these options:

| Option                                                                                    | Effect                                           | Limit                                                                                       |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| Disconnect it at [claude.ai/customize/connectors](https://claude.ai/customize/connectors) | The cloud host no longer passes it in.           | The connector also leaves claude.ai chat and the other apps.                                |
| An allowlist in managed settings that lists only your own servers                         | Claude Code loads no other server.               | Needs an organization owner. The MCP documentation gives this option for cloud sessions.    |
| `deniedMcpServers` in the committed `.claude/settings.json`                               | Blocks a server by name when the session starts. | Not tested. The documentation does not say clearly that a project file counts for this key. |
| `permissions.deny` with `mcp__<server>` in the committed `.claude/settings.json`          | Blocks calls to the tools of the server.         | Not tested. The documentation does not say that the tools leave the context.                |

A denylist entry with the URL of a connector may not match, because the cloud host can pass the connector in under a different URL.

## Desktop app

In the local and SSH sessions of the desktop app, `disableClaudeAiConnectors` works only from managed settings. The key in `settings-minimal.json` does not reach those sessions, and the shell functions do not start them. See [`limits.md`](limits.md).
