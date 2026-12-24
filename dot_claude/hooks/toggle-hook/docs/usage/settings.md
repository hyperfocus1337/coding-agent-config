# Settings

## Scopes

The command has three scopes:

| Scope      | State                                                                                                                       | Lasts                     |
| ---------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| Session    | `AGENT_HOOKS_DISABLE`, a list of hook and `<hook>.<tool>` names, separated by spaces or commas, in the process of the agent | Until you quit the agent  |
| Repository | `agent-hook.<hook>.enabled`, and `agent-hook.<hook>.<formatter>`, in `.git/config` of the session repository                | Until you change it again |
| Global     | The same keys in `~/.gitconfig`, or in the file that `GIT_CONFIG_GLOBAL` names                                              | Until you change it again |

A repository key wins over a global key. A hook does nothing when a scope turns it off. Each of the 5 hooks reads the variable and the git config on each run. File hooks read the git config in the repository of each file, with `git config --type=bool --get`, so a session can edit files in more than one repository.

`block-destructive-commands` reads it in the hook process directory for Claude Code and Codex, and in the session directory for pi, omp, and Freehand. A value that is not a boolean, such as `banana`, keeps the hook on.

The session scope changes the variable in the process of the agent itself. Nothing goes to disk, so the change does not reach another session, and chezmoi sees no drift. In Claude Code, `lint-code` and `type-check-code` are command hooks, which Claude Code starts as a new process: each one gets the variable as Claude Code has it when Claude Code starts the hook.

The repository scope runs `git config --local` in the session folder. To move a key off its default, it writes the value. To move a key back to its default, it removes the key. When a file outside the repository, such as `~/.config/git/config`, still decides, the command writes the value in the repository, which wins.

A key in a file that `.git/config` includes, or in the config of a worktree, also shows as `(repo)`. The command does not change those files, and a worktree key wins over the value that the command writes.

The global scope reads all global files, and writes `~/.gitconfig`, or the file that `GIT_CONFIG_GLOBAL` names. It never writes `~/.config/git/config`, because chezmoi manages that file. Plain `git config --global` writes there when `~/.gitconfig` does not exist. Git reads `~/.gitconfig` after `~/.config/git/config`, so a value in `~/.gitconfig` wins. A global write cannot win over a repository key: the command then tells you to use `--repo`.

`/clear` in Claude Code and `/new` in pi keep the process, so they also keep the session toggle. Quit the agent to turn all session toggles on again.

## Set the values yourself

You can set `AGENT_HOOKS_DISABLE` before you start an agent. This command starts Claude Code with `lint-prose` off, and the status line shows it:

```sh
AGENT_HOOKS_DISABLE=lint-prose claude
```

You can also write the keys yourself, in your own terminal:

```sh
git config agent-hook.lint-prose.enabled false
git config agent-hook.format-code.shfmt false
git config --unset agent-hook.lint-prose.enabled
git config --file ~/.gitconfig agent-hook.format-code.oxfmt false
```

In Codex, these are the only ways to turn a hook off.
