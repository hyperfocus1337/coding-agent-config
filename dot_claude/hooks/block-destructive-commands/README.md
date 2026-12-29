# block-destructive-commands

Blocks a shell command that [dcg](https://github.com/Dicklesworthstone/destructive_command_guard) (destructive_command_guard) denies, for example `git reset --hard`, `rm -rf` outside a temporary directory, or `DROP TABLE`. It also blocks a command that prints an env file, and in pi and omp a `read` or `grep` call on one. dcg is a Rust binary with its own rule packs. The hook works in Claude Code, pi, omp, Codex, and Freehand.

## Requirements

- **dcg** at `~/.local/bin/dcg`. mise installs it and makes the link. When the link is missing, run `mise install -f github:Dicklesworthstone/destructive_command_guard`.
- **Node** on `PATH`, for Claude Code, Codex, and Freehand.
- **Claude Code 2.1.295 or later** and **Codex 0.173.0 or later**, which can block when the hook itself fails.
- **Codex trust:** after an apply that adds or changes the hook entry, trust it in a new Codex session. Until then, the guard is off in new Codex sessions. See [Codex trust](docs/usage/install.md#codex-trust).

[Install](docs/usage/install.md) gives the version pins and the upgrade steps.

## What you see

The agent gets the reason of dcg first, with the request to look for a safer command. When it runs the same command again, Claude Code, pi, and omp ask you to confirm it. The other agents keep the block, and you approve one run with `dcg allow-once <code>`. See [Approve a command](docs/usage/approval.md).

The hook fails closed: when dcg is missing, fails, or takes more than 5 s, the command is blocked. When dcg runs but cannot verify a command, Claude Code asks you and the other agents block it. See [Failure behavior](docs/usage/failures.md).

## Turn it off

**Warning:** Turning this hook off skips all dcg checks, including the ones that protect the git guards and the hook toggles. Prefer `dcg allow-once <code>` for one command.

| Scope            | Command                                            |
| ---------------- | -------------------------------------------------- |
| Session          | `/toggle-hook block-destructive-commands`          |
| One repository   | `/toggle-hook --repo block-destructive-commands`   |
| All repositories | `/toggle-hook --global block-destructive-commands` |

Codex and Freehand have no `/toggle-hook` command. In a Claude Code cloud session the hook is off. [Settings](docs/usage/settings.md) gives the details, and the configuration of the dcg rules.

## Docs

[`docs/README.md`](docs/README.md) lists all pages: usage, and the technical pages for a person or an agent that changes the hook. Run the tests with `node test/check.ts`, see [testing](docs/internals/testing.md).
