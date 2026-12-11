---
description: Review code changes with a Claude Code subagent on a model you choose.
argument-hint: "[fable | opus | sonnet | haiku] [--uncommitted | --base <branch> | --commit <sha>] [<instructions>]"
allowed-tools: Agent, Bash(git status:*), Bash(git diff:*), Bash(git show:*), Bash(git log:*), Bash(git symbolic-ref:*), Bash(git merge-base:*), Bash(git rev-parse:*), Bash(git ls-files:*), Bash(rg:*), Bash(fd:*), Read
disable-model-invocation: true
---

Review code changes with one `general-purpose` subagent from the Agent tool. If the Agent tool is not available, for example in pi, stop and say that this command needs Claude Code. The arguments are: $ARGUMENTS

Run each shell command alone and with literal values. A command with `;`, `&&`, `$(...)`, or a shell variable can need approval.

## Arguments

The arguments are `[<model>] [--uncommitted | --base <branch> | --commit <sha>] [<instructions>]`. Each part is optional. Read them from left to right:

1. **Model:** if the first word is `fable`, `opus`, `sonnet`, or `haiku` in any letter case, give it in lowercase as the `model` of the Agent tool. If the first word starts with `claude-`, stop: the Agent tool accepts only these four names. Without a model, leave out `model`, so the subagent uses the default subagent model.
2. **Scope flag:** if the next word is a scope flag from the table below, use it and the ref after it, if the flag takes one. Stop with an error if the ref starts with `-` or contains `'`. Otherwise get its commit ID with `git rev-parse --verify --quiet '<ref>^{commit}'`, and stop with an error if that prints nothing. Use the commit ID, not the ref, in all later commands.
3. **Instructions:** all text that is left.

If the second word is a scope flag but the first word is not a model, stop and show the valid models: the first word is probably a mistyped model. Instructions that start with a model name, such as `haiku`, need a scope flag before them.

| Scope flag        | Changes to review                                   |
| ----------------- | --------------------------------------------------- |
| `--uncommitted`   | The staged, unstaged, and untracked changes.        |
| `--base <branch>` | The changes on the current branch since `<branch>`. |
| `--commit <sha>`  | The changes that one commit made.                   |

Without a scope flag, use `--uncommitted` if `git status --porcelain --untracked-files=normal` prints anything. Otherwise use `--base <default>`. `<default>` is the output of `git symbolic-ref --short refs/remotes/origin/HEAD`, such as `origin/main`, or `origin/main` if that command fails. Check `<default>` as a ref in step 2.

For `--base`, get `<merge-base>` from `git merge-base HEAD <commit ID>`. Stop with an error if it prints nothing, for example in a shallow clone. If it is the same commit as `git rev-parse HEAD`, stop and say that there is nothing to review.

## Subagent

Run the subagent in the foreground, and give it a prompt with the repository root from `git rev-parse --show-toplevel`, the scope, the instructions, and the steps below. The subagent does not see this conversation, so put everything that it needs in the prompt.

1. Get the changes for the scope. Run each git command as it is shown, without `cd` or `git -C`: git finds the repository from any of its directories.

   | Scope             | Commands                                                                                                                                                               |
   | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | `--uncommitted`   | `git diff --cached` for the staged changes, `git diff` for the unstaged changes, and `git ls-files --others --exclude-standard --full-name :/` for the untracked files |
   | `--base <branch>` | `git diff <merge-base> HEAD`                                                                                                                                           |
   | `--commit <sha>`  | `git show --diff-merges=first-parent <commit ID>`, which also shows the changes of a merge commit                                                                      |

   Read each untracked text file in full, from the repository root. For a symlink, review the path that it points to as text, and do not read the target. Do not read binary files: name them in the report.

2. Read the code around each change where you need context. Do not change files: only this prompt stops you, because a `general-purpose` subagent has the edit tools. Check each change from these four angles:
   - **Bugs:** wrong logic, edge cases that the code does not handle, and errors that it does not catch.
   - **Security issues:** unsafe input, exposed secrets, and commands or paths that a user can control.
   - **Regressions:** behavior that callers, tests, or users rely on and that the change breaks.
   - **Missing tests:** new logic or a fixed bug without a test.

   Follow the instructions, if there are any.

3. Report each finding with a priority from P0 (must fix) to P3 (minor), its `file:line`, the problem, and a fix, highest priority first. If you find nothing, say so.

Show the report of the subagent as it wrote it. Do not add findings. Name the model that you gave as `model`. Without one, say that the default subagent model ran.
