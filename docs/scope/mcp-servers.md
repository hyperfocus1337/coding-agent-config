# Project-scoped MCP servers

Some MCP servers make sense only inside a single project rather than installed user-wide through the root [`apm.yml`](../../apm.yml). This page is the catalog of those servers. The machine-readable source of truth is the `install-mcp` skill's registry at [`dot_claude/skills/install-mcp/assets/servers.json`](../../dot_claude/skills/install-mcp/assets/servers.json); this page is the human companion to it, so when the two disagree the registry wins.

## Installing

Do not wire these up by hand. Ask Claude to "install the <server> MCP server in this project", or invoke the `install-agent-resources` skill and pick the MCP channel. That routes to `install-mcp`, which is also invocable by exact name. It prompts for the server, the scope, and the coding agent(s) to target, fills in any placeholder values, checks the required secrets and stdio commands, and installs through a project `apm.yml` with `apm mcp install`. The same manifest fans the server out to Claude Code, Cursor, Codex, and Gemini in one step, so there is no per-agent config to maintain.

The skill needs `apm` on `PATH`. It writes each agent's native config (Claude to the project root `.mcp.json`, Cursor to `.cursor/mcp.json`, Codex to `.codex/config.toml`, Gemini to `.gemini/settings.json`) and merges into any existing config rather than overwriting it.

## Catalog

Print the servers as a table, or the skill, plugin, and MCP catalogs as one table with an optional filter:

```
just catalog -k mcp -c id,secrets,use
just catalog figma
```

Secrets shown as `${VAR}` stay as literal placeholders in the config and are interpolated from the environment when the agent launches. If a required secret is not already set, the skill offers to scaffold a `.env` or `.envrc` in the project root (empty placeholders, never real values) for you to fill in, or points you at the server's official auth flow instead. Add that file to `.gitignore`, and note the value only reaches the agent if it is in the environment at launch (direnv loads `.envrc` automatically; a plain `.env` needs your shell or tooling to load it). Values marked "prompted" are asked for at install time and baked into the config as literals.

### tessl (stdio)

Tessl platform for AI-assisted software engineering workflows. Runs by launching the local `tessl` CLI, which must be on `PATH`. Authenticate either by running `tessl auth login` once, or by exporting `TESSL_TOKEN` (generate one with `tessl api-key create`). Docs: [docs.tessl.io](https://docs.tessl.io/reference/custom-agent-setup).

### stitch (http)

Google Stitch hosted tooling. Requires a valid `X-Goog-Api-Key` header sourced from `STITCH_API_KEY`. Docs: [stitch.withgoogle.com/docs/mcp/setup](https://stitch.withgoogle.com/docs/mcp/setup).

### directus (http)

Interact with a Directus instance: collections, fields, items, files, flows, and schema. The instance `/mcp` endpoint URL is prompted for at install time. Needs `DIRECTUS_TOKEN`, a generated bearer token. Docs: [directus.io/docs/guides/ai/mcp](https://directus.io/docs/guides/ai/mcp).

The 12 Directus skills install separately through the `directus/agent-skills/skills/<name>` APM row in `install-skills`. Claude Code can take the `directus@directus-agent-skills` plugin through `install-plugins` instead, which bundles the same skills and the Directus docs MCP server, not this instance server. Do not install both the APM row and the plugin.

### directus-docs (http)

The hosted Directus docs server: it searches and reads the Directus documentation and selected Directus GitHub source. Endpoint: `https://directus.com/docs/mcp`. It needs no authentication and has no access to a Directus instance, so take the `directus` row too for that. The URL must keep the `/docs` prefix. Docs: [directus.com/docs/mcp-help](https://directus.com/docs/mcp-help).

Claude Code can take the `directus@directus-agent-skills` plugin through `install-plugins` instead, which bundles this server and the 12 Directus skills. Do not install both.

### claude-design (http)

Anthropic's hosted design MCP, backing Claude's design and artifact styling tooling. Authenticates through your existing Claude Code credentials, so no extra secret is needed. Endpoint: `https://api.anthropic.com/v1/design/mcp`.

### orbit (http)

GitLab Orbit tooling over the GitLab API. The endpoint URL is prompted for and defaults to `https://gitlab.com/api/v4/orbit/mcp`; point it at your own instance if you are not on gitlab.com. If your instance rejects unauthenticated requests, add an `Authorization: Bearer ${GITLAB_TOKEN}` header and export `GITLAB_TOKEN`.

### paper (http)

Paper's hosted design canvas: read and write artboards, computed styles, text, and design tokens. Endpoint: `https://mcp.paper.design`. It signs in with a Paper account through OAuth on first use (`/mcp` in Claude Code, `codex mcp login paper` in Codex), so no secret and no desktop app are needed. Docs: [paper-design/agent-plugins](https://github.com/paper-design/agent-plugins).

On a machine that runs Paper Desktop, Claude Code can take the `paper-desktop@paper` plugin through `install-plugins` instead; it talks to the running app and acts on the open file. Do not install both.

### mobbin (http)

Mobbin's library of real app screens, flows, and website sections, for UI design references. Endpoint: `https://api.mobbin.com/mcp`. It signs in with a Mobbin account through OAuth on first use (`/mcp` in Claude Code, `codex mcp login mobbin` in Codex, `/mcp auth mobbin` in Gemini CLI), so no secret is needed. It needs a Mobbin Pro, Team, or Enterprise plan. Docs: [docs.mobbin.com/mcp](https://docs.mobbin.com/mcp/introduction).

The 4 Mobbin skills install separately through the `mobbin/skills/skills/<name>` APM row in `install-skills`, which also reaches harnesses other than Claude Code. Claude Code can take the `mobbin@mobbin` plugin through `install-plugins` instead, which bundles the same server and skills. Do not install both.

### figma (http)

Figma's remote server: it reads designs, variables, and components, and writes designs back into Figma files. Endpoint: `https://mcp.figma.com/mcp`. It signs in with a Figma account through OAuth on first use (`/mcp` in Claude Code), so no secret is needed. Pi can receive `OAuth dynamic client registration failed with status 403: Forbidden` before browser sign-in. Docs: [developers.figma.com](https://developers.figma.com/docs/figma-mcp-server/).

For Pi, set `oauth.clientName` to `Claude Code` on the Figma entry in `.pi/mcp.json` (project scope) or `~/.pi/agent/mcp.json` (user scope):

```json
{
  "mcpServers": {
    "figma": {
      "url": "https://mcp.figma.com/mcp",
      "oauth": {
        "clientName": "Claude Code"
      }
    }
  }
}
```

Merge this entry into the existing configuration and keep other servers unchanged. This changes the OAuth registration name; Pi remains the MCP client. Keep this Pi-only setting out of the shared APM dependency and other agents' configurations. After the change, run `/reload`, `/mcp logout figma`, then `/mcp login figma` in Pi to register again. This workaround was verified on both a host and a devcontainer; each environment needs its own sign-in.

The Figma skills install separately through the `figma/mcp-server-guide/skills/<name>` APM row in `install-skills`. Claude Code can take the `figma@claude-plugins-official` plugin through `install-plugins` instead, which bundles the same server and all 17 skills. Do not install both.
