# toggle-hook

Adds the `/toggle-hook` command, which turns a supported hook, or one tool of a hook, off or on. Without a flag, the change lasts until you quit the agent. With `--repo`, the change goes in the git config of the session repository, and with `--global` in your global git config. Both last across sessions. Use it when a formatter fights the style of a repo, or when a linter reports on a file that you do not own, and you do not want to restart the agent.

The command works in Claude Code, pi, and omp. Codex has no extension commands: set `AGENT_HOOKS_DISABLE` when you start it, or run `git config` in your own terminal, see [Settings](docs/usage/settings.md).

## Use it

| Command                            | Result                                   |
| ---------------------------------- | ---------------------------------------- |
| `/toggle-hook`                     | Lists the state of each hook and tool    |
| `/toggle-hook lint-prose`          | Flips one hook until you quit            |
| `/toggle-hook format-code.oxfmt`   | Flips one tool of a hook until you quit  |
| `/toggle-hook all`                 | Flips all supported hooks until you quit |
| `/toggle-hook --repo lint-prose`   | Flips the hook in the session repository |
| `/toggle-hook --global lint-prose` | Flips the hook in your global git config |

The status line shows the hooks that are off. [The command](docs/usage/command.md) gives each argument, the completion, and an example of the list.

## Which hooks have a toggle

The advisory hooks `format-code`, `lint-code`, `lint-prose`, and `type-check-code`, and the guard `block-destructive-commands`. The other guards have their own overrides. [Supported hooks](docs/usage/hooks.md) lists the tools of each hook.

**Warning:** `all` also turns off `block-destructive-commands`, which skips all dcg checks. Prefer `dcg allow-once <code>` to approve one command.

## Requirements

- **Claude Code:** the mod needs Claude Code 2.1.296 or later, the oldest version tested.
- **pi and omp:** `pi.ts` runs in the runtime of the agent and needs no `node` on `PATH`.
- **git** 2.26 or later, for `--repo`, `--global`, and the git config state in the list and the status line.

## Docs

[`docs/README.md`](docs/README.md) lists all pages: usage, and the technical pages for a person or an agent that changes the hook. Run the tests with `node test/check.ts`, see [testing](docs/internals/testing.md).
