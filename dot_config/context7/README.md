# context7 configuration

[`executable_headers`](executable_headers) prints the `Authorization` header of the Context7 MCP server as JSON. Claude Code runs it as `headersHelper` and Codex as `http_headers_helper`, each time they connect. [`.chezmoiscripts/run_onchange_after_10-context7-mcp.sh.tmpl`](../../.chezmoiscripts/run_onchange_after_10-context7-mcp.sh.tmpl) registers the server.

The script reads `CONTEXT7_API_KEY` from the `.env` of the chezmoi source, through the `.env` symlink that [`symlink_dot_env.tmpl`](symlink_dot_env.tmpl) makes. The name matters: the rules that keep agents from printing env files match it. Thus no agent config holds the key. When the `.env` has no key, as in a cloud session, the script uses the `CONTEXT7_API_KEY` environment variable. With no key at all it prints `{}`, and Context7 gets requests without a key.
