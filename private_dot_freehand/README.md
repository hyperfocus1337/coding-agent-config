# Freehand directory

chezmoi applies this directory to `~/.freehand`, the home of [Freehand](https://github.com/microsoft/FreeHand). This README stays in the repository. Written against Freehand 0.1.5.

| Source                                                                                                 | Target                    | Role                                                                 |
| ------------------------------------------------------------------------------------------------------ | ------------------------- | -------------------------------------------------------------------- |
| [`modify_config.json`](modify_config.json)                                                             | `~/.freehand/config.json` | Sets the `pre_bash` hook. Each other key stays as Freehand wrote it. |
| [`symlink_skills`](symlink_skills)                                                                     | `~/.freehand/skills`      | A link to `~/.claude/skills`.                                        |
| [`10-freehand-commands`](../.chezmoiscripts/run_onchange_after_10-freehand-commands.sh.tmpl), a script | `~/.freehand/commands`    | One link for each command of `~/.claude/commands`.                   |

The directory has the `private_` prefix because Freehand sets `~/.freehand` to mode 0700 at each start, to keep other accounts out of the sessions.

## Install

This repository does not install Freehand. mise installs it from the `pypi:freehand-ai` pin in two places, and `update mise` on the host keeps the two versions equal:

| Environment | Pin                                                              |
| ----------- | ---------------------------------------------------------------- |
| Host        | `dot_config/mise/config.toml` in the chezmoi dotfiles repository |
| Sandbox     | `mise.toml` in the coding-agent-sandbox repository               |

## Hook

Freehand has no sandbox and no approval prompt: each command of the model runs at once, with your permissions. So the `pre_bash` hook runs [`freehand.ts`](../dot_claude/hooks/block-destructive-commands/freehand.ts) of [block-destructive-commands](../dot_claude/hooks/block-destructive-commands/README.md), which blocks a command that dcg denies. The hook needs Node 23.6 or later on the `PATH` of Freehand, and it blocks each command when Node is missing.

This is the only hook that runs in Freehand. The other hooks of [`dot_claude/hooks`](../dot_claude/hooks/README.md) have no Freehand adapter. [Hook platforms](../docs/hooks/platforms.md#freehand) gives the limits of the hook API.

## Settings

Freehand writes `config.json` itself: `/model`, the trust answer for a folder, and `freehand mcp add` each change it. So [`modify_config.json`](modify_config.json) is a modify script, as for the settings of pi. It replaces `hooks.pre_bash` and keeps each other key. Freehand refuses to start with a `config.json` that is not valid JSON, and reads no settings from a repository.

The target is not private: Freehand writes the file with mode 0644 at each change, so a private target would show a difference after each one. The logins are in `auth.json`, which Freehand keeps at mode 0600 and this repository does not track.

## No global instructions

This repository gives Freehand no `~/.freehand/AGENTS.md`, so the rules of [`dot_claude/rules`](../dot_claude/rules/README.md) do not reach it. Freehand starts with about 200 words of instructions. The rules would add about 1,000 words, and they name tools and hooks that Freehand does not have. In a folder that you trust, Freehand still gives the model the `AGENTS.md` or `CLAUDE.md` of the repository.

## Skills

Freehand finds a skill as `~/.freehand/skills/<name>/SKILL.md`, one level deep. In the first message of a session it gives the model one line for each skill, and the model reads a skill file only when a task matches. Each skill is also a slash command: `/tdd` tells the model to read that skill and follow it. A skill with `disable-model-invocation: true` in its front matter gets no line, and stays a slash command.

## Commands

Freehand reads a slash command as `~/.freehand/commands/<name>.md`, from one flat directory, and a name has only `a-z`, `0-9`, `-` and `_`. So the script makes one link for each command of `~/.claude/commands`, with `-` where Claude Code has `:`:

| File                   | Claude Code          | Freehand             |
| ---------------------- | -------------------- | -------------------- |
| `git/commit/single.md` | `/git:commit:single` | `/git-commit-single` |
| `chezmoi.md`           | `/chezmoi`           | `/chezmoi`           |

A command adds nothing to the first message. Freehand sends its text when you type the command, with your words in the place of `$ARGUMENTS`. The `/` menu shows the `description` of each command.

Limits:

- Freehand does not run a `` !`command` `` span before it sends the text, as Claude Code does. The model gets the span as text and must run the command itself. 22 of the 73 commands have such a span.
- Freehand removes the front matter, so `allowed-tools` has no effect.
- A command that names another command gives the Claude Code name, such as `/git:commit:single`.
- A command takes the place of a skill with the same name, and Freehand keeps its own commands, such as `/review`.
- A file of your own in `~/.freehand/commands` stays. The script skips a command that would get the same name, and a name that Freehand cannot load, with a line on stderr.
- `chezmoi apply <path>` skips scripts. After you add, remove or rename a command, run `just chezmoi` without a path.
