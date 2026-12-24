# Failure behavior

The hook fails closed: when it cannot check the message, the commit blocks.

- **No `node` on the `PATH` of git:** the command prints a block message that names the problem and exits 1. This also occurs for your own commits, before `main.ts` can see that no agent variable is set.
- **A `node` older than 23.6, or an error in `main.ts`:** `node` exits with an error and its error text, and git stops the commit.
- **An older git:** git ignores the `hook.*` entries, so the hook does not run.
