---
description: Review code changes with a Claude Code subagent on a model you choose.
argument-hint: "[fable | opus | sonnet | haiku] [--uncommitted | --base <branch> | --commit <sha>] [<instructions>]"
disable-model-invocation: true
---

Review code changes with one `general-purpose` subagent from the Agent tool. If the Agent tool is not available, for example in pi, stop and say that this command needs Claude Code. The arguments are: $ARGUMENTS

## Arguments

Read `[<model>] [<scope flag>] [<instructions>]` from left to right. Each part is optional.

1. **Model:** `fable`, `opus`, `sonnet`, or `haiku` in any letter case, given in lowercase as the `model` of the Agent tool. If the first word is not a model, but starts with `claude-` or comes before a scope flag, stop and show these four names. Without a model, leave out `model`.
2. **Scope flag:** `--uncommitted`, `--base <branch>`, or `--commit <sha>`. Without one, use `--uncommitted` if `git status --porcelain --untracked-files=normal` prints anything. Otherwise use `--base` with the output of `git symbolic-ref --short refs/remotes/origin/HEAD`, or `origin/main` if that fails.
3. **Instructions:** all text that is left.

Stop with an error if a ref starts with `-` or contains `'`. Otherwise get its commit ID with `git rev-parse --verify --quiet '<ref>^{commit}'`, and use that ID in all later commands. For `--base`, get `<merge-base>` from `git merge-base HEAD <commit ID>`. Stop if either command prints nothing, or if the merge base is `HEAD`: then there is nothing to review.

## Subagent

Run the subagent in the foreground. Its prompt holds the repository root, the scope, the instructions, and these steps:

1. Get the changes for the scope:
   - `--uncommitted`: `git diff --cached`, `git diff`, and `git ls-files --others --exclude-standard --full-name :/` for the untracked files. Read each untracked text file in full, from the repository root. For a symlink, review the path that it points to, and do not read the target. Name binary files in the report, and do not read them.
   - `--base`: `git diff <merge-base> HEAD`.
   - `--commit`: `git show --diff-merges=first-parent <commit ID>`, which also shows the changes of a merge commit.
2. Read the code around each change where you need context. Do not change files. Check each change for bugs, security issues, regressions for callers, tests, or users, and missing tests. Follow the instructions, if there are any.
3. Report each finding with a priority from P0 (must fix) to P3 (minor), its `file:line`, the problem, and a fix, highest priority first. If you find nothing, say so.

Show the report as the subagent wrote it, without findings of your own. Name the model that you gave as `model`, or say that the default subagent model ran.
