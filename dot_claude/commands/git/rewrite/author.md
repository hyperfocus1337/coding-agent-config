---
allowed-tools: Bash(git rebase:*), Bash(git log:*), Bash(git branch:*), Bash(git status:*)
description: Rewrite the author of the whole branch (or the last N commits) via rebase.
argument-hint: '"Firstname Lastname <firstname.lastname@company.com>" [count|all]'
arguments: [author, count]
disable-model-invocation: true
---

## Context

- Current branch: !`git branch --show-current`
- Recent commits with authors: !`git log --pretty=format:'%h %an <%ae> %s' -10`
- Working tree status: !`git status --short`

## Your task

Rewrite commit authorship on the current branch to a new author.

Arguments: `$ARGUMENTS`

- `$author` (required): new author, formatted `"Firstname Lastname <firstname.lastname@company.com>"`. If it is missing, ask for it.
- `$count` (optional): number of commits back from HEAD to rewrite, or `all` for the entire branch from the root. If it is missing and the user did not clearly mean the whole branch, confirm the scope.

These values are substituted before the command runs, they are not shell variables. An empty value turns `HEAD~\$count` into `HEAD~`, which git reads as `HEAD~1`. Never run a `HEAD~` with no number or with `all`.

## Safety

Before running:

- If `git status --short` shows changes, stop and tell the user to commit or stash first.
- Recommend a backup ref: `git branch backup/$(git branch --show-current) HEAD`. Recover with `git reset --hard backup/<branch>`.
- Warn that commits which are already pushed need a force-push (`git push --force-with-lease`), and that anyone else who has the branch must reset.
- Proceed only after the user confirms.

## Commands to execute

Entire branch (`$count` is `all`):

```bash
GIT_SEQUENCE_EDITOR=true git rebase --root \
  --exec 'git commit --amend --author="$author" --no-edit'
```

Last N commits (`$count` is a number):

```bash
GIT_SEQUENCE_EDITOR=true git rebase -i HEAD~$count \
  --exec 'git commit --amend --author="$author" --no-edit'
```

After the rebase, show `git log --pretty=format:'%h %an <%ae> %s' -10`.
