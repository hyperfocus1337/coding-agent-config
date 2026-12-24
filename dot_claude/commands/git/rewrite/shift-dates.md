---
allowed-tools: Bash(git rebase:*), Bash(git log:*), Bash(git branch:*), Bash(git status:*)
description: Shift the commit dates of the last N commits by a number of hours (macOS/BSD date).
argument-hint: signed hours (e.g. +2 or -3), then commit count
arguments: [hours, count]
disable-model-invocation: true
---

## Context

- Current branch: !`git branch --show-current`
- Recent commits with dates: !`git log --pretty=format:'%h %ci %s' -10`
- Working tree status: !`git status --short`

## Your task

Shift the committer and author dates of the last N commits by a fixed number of hours.

Arguments: `$ARGUMENTS`

- `$hours` (required): signed hours to shift. Must include the sign: `+1`, `-3`.
- `$count` (required): how many commits back from HEAD to rewrite, e.g. `5`.

These values are substituted before the command runs, they are not shell variables. If either is missing, ask, and never run the command with an empty value: `HEAD~\$count` becomes `HEAD~`, which git reads as `HEAD~1`.

## Safety

Before running:

- If `git status --short` shows changes, stop and tell the user to commit or stash first.
- Recommend a backup ref: `git branch backup/$(git branch --show-current) HEAD`. Recover with `git reset --hard backup/<branch>`.
- If these commits were pushed, warn that a force-push (`git push --force-with-lease`) is needed.
- Proceed only after the user confirms.

## Command to execute

The script supports GNU and BSD `date`, and `%z` keeps the original timezone offset.

```bash
GIT_SEQUENCE_EDITOR=true git rebase -i --exec '
  CURRENT_DATE="$(git show -s --format=%ci HEAD)"
  if date --version >/dev/null 2>&1; then
    NEW_DATE="$(date -d "$CURRENT_DATE $hours hours" +"%Y-%m-%dT%H:%M:%S%z")"
  else
    NEW_DATE="$(date -j -v"$hours"H -f "%Y-%m-%d %H:%M:%S %z" "$CURRENT_DATE" +"%Y-%m-%dT%H:%M:%S%z")"
  fi
  GIT_COMMITTER_DATE="$NEW_DATE" GIT_AUTHOR_DATE="$NEW_DATE" \
    git commit --amend --no-edit --date "$NEW_DATE"
' HEAD~$count
```

After the rebase, show `git log --pretty=format:'%h %ci %s' -10`.
