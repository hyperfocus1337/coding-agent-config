# Install an MCP server at user scope

Step 8 of the `install-mcp` skill. Do it only after the user confirms the write.

Locate the config repo in this order: `$AGENT_CONFIG_REPO`, then `/Users/*/Repositories/agents/coding-agent-config` if it exists, then ask.

Resolve the dep as in step 3, then run the same `apm mcp install` command from the config repo root so it writes that manifest, and install globally:

```bash
cd <config-repo>
apm mcp install <name> --transport http --url https://example.com/mcp
./scripts/extensions/apm/install.sh
```

That script stages the manifest into `~/.apm/` and runs `apm install -g --update --force`, because `apm install -g` reads `~/.apm/`, not the working directory. The root manifest carries its own `targets:` list, today `claude` only; another agent needs that agent added there, which fans every dep of the manifest out to it. Tell the user to commit the `apm.yml` change.
