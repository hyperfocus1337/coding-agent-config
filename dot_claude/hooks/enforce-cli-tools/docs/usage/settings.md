# Settings

## Rules

[`rules`](../../rules) holds one `<banned> <replacement>` pair on each line. The hook ignores blank lines and lines that start with `#`:

```text
npm	pnpm
yarn pnpm
```

To enforce another tool, add a line. The replacement takes the rest of the line, so it can be several words: `npx	pnpm dlx` blocks `npx create-vite app` and suggests `pnpm dlx create-vite app`.

## Allow a tool in one repo

Create `.agent-allow-cli-tools` in the repo root, with one tool on each line. The hook ignores blank lines and text after `#`:

```sh
# .agent-allow-cli-tools
npm # this client's repo is npm-only, package-lock.json is committed
```

The file stays across sessions. Use it for a repo that does not use pnpm. The exemption is for you, the user of this hook, so keep the file out of git with the exclude file of the repo, not `.gitignore`.

This command adds the exclude line. One line covers the allow files of both guards, `enforce-cli-tools` and `block-secret-commits`, and all worktrees share the exclude file:

```sh
echo '.agent-allow-*' >> "$(git rev-parse --path-format=absolute --git-path info/exclude)"
```

The hook reads the file from the project root of the session:

- **Claude Code:** `$.session.root()`.
- **pi and omp:** the working directory of the agent. pi reads the file only when `ctx.isProjectTrusted()` is true, so a project that pi does not trust cannot allow a tool for itself. pi trusts a folder that has no pi project resources.
- **Codex:** `CLAUDE_PROJECT_DIR`, else the payload `cwd`, else the working directory of `command.ts`.

## Allow a tool for one session

Set `AGENT_ALLOW_CLI_TOOLS` to the tools to exempt, separated by whitespace or colons:

```sh
AGENT_ALLOW_CLI_TOOLS=npm:yarn
```

Use it for a one-off, or for a session that must leave no trace in the repo.

## Turn the hook off

The allow file and the variable add to each other, and each names the tools that stay allowed. An exemption for `npm` keeps every other rule, so neither override turns the whole hook off.

The hook does not read `AGENT_HOOKS_DISABLE`, so [`/toggle-hook`](../../../toggle-hook/README.md) cannot turn it off. To turn it off in one agent, remove its entry from the file in the "Loaded by" column of the [adapter table](../internals/architecture.md#adapters).
