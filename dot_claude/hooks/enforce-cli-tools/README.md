# enforce-cli-tools

Blocks a shell command that runs a banned CLI tool and tells the model which tool to use instead. The line in `rules/tools.md` makes blocks rare, and the hook catches the cases where the model misses that instruction.

It works in Claude Code, pi, omp, and Codex.

## What it checks

The hook runs before each shell call: Bash and Monitor in Claude Code, Bash in Codex, and bash in pi and omp. It blocks the call when a banned tool is in command position. The shipped rules ban `npm` and `yarn`, with `pnpm` as the replacement.

The rules are data, not code. To ban another tool, add one line to [`rules`](rules). See [Rules](docs/usage/settings.md#rules).

Only the first word of a command counts, also after a wrapper such as `sudo` or a keyword such as `then`, and in the string of `bash -c`. So `cd web && yarn add x` is blocked, and `rg npm` is not. [What the hook blocks](docs/usage/matching.md) gives the full rules and the known gaps.

## Requirements

- **Claude Code:** version 2.1.296 or later, the oldest version tested.
- **pi and omp:** none. They load `pi.ts` in their own runtime.
- **Codex:** Node 23.6 or later on `PATH`. This version runs `.ts` files without a flag.

Codex runs a hook only after you trust its entry. After the change from `hook.sh` to `command.ts`, trust the hooks again in the Codex TUI, on the host and in the devcontainer. See [`docs/agents/codex.md`](../../../docs/agents/codex.md#trust).

## What you see

The model gets a message that names the replacement, and for a one-line command also the corrected command. See [Messages](docs/usage/messages.md). A broken hook never blocks a command, see [Failure behavior](docs/usage/failures.md).

## Allow a tool

| Scope          | How                                                             |
| -------------- | --------------------------------------------------------------- |
| One repository | Add the tool to `.agent-allow-cli-tools` in the repository root |
| One session    | Start the agent with `AGENT_ALLOW_CLI_TOOLS=npm`                |

`/toggle-hook` cannot turn this hook off. [Settings](docs/usage/settings.md) tells how to keep the allow file out of git, how to add a rule, and how to remove the hook.

## Docs

[`docs/README.md`](docs/README.md) lists all pages: usage, and the technical pages for a person or an agent that changes the hook. Run the tests with `node test/check.ts`, see [testing](docs/internals/testing.md).
