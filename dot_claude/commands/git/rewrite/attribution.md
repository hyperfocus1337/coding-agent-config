---
allowed-tools: Bash(git rebase:*), Bash(git log:*), Bash(git branch:*), Bash(git status:*), Bash(git rev-list:*), Bash(git diff:*)
description: Remove coding agent attribution from the whole branch (or the last N commits) via rebase.
argument-hint: '"Firstname Lastname <firstname.lastname@company.com>" [count|all]'
arguments: [author, count]
disable-model-invocation: true
---

## Context

- Current branch and upstream: !`git status --short --branch`
- Commits on the first-parent chain: !`git rev-list --count --first-parent HEAD`
- Recent commits (author | committer | subject | trailers): !`git log --graph --format='%h %an <%ae> | %cn <%ce> | %s | %(trailers:only,unfold,separator=; )' -15`

## Your task

Set a new author on commits of the current branch, and remove these lines from each message:

- Every `Co-authored-by:` line, in any letter case and for any co-author, because each agent uses its own name and address. A human co-author also goes.
- The trailers `Assisted-by:`, `Claude-Session:`, `Amp-Thread-ID:`, `Agent-Logs-Url:`, and `Made-with:`.
- A "Generated with" line that starts with an emoji. A line without an emoji, such as "Generated with protoc", stays.

When the user asks to keep the trailers, only the author changes. The committer becomes the local git identity in both cases.

### Arguments

Arguments: `$ARGUMENTS`

- `$author` (required): new author, formatted `"Firstname Lastname <firstname.lastname@company.com>"`. If it is missing, ask for it.
- `$count` (optional): number of commits back from HEAD to rewrite, or `all` for the entire branch from the root. If it is missing and the user did not clearly mean the whole branch, confirm the scope.

These values are substituted before the command runs, they are not shell variables. An empty value turns `HEAD~\$count` into `HEAD~`, which git reads as `HEAD~1`. Never run a `HEAD~` with no number or with `all`.

## Safety

Before running:

- If `git status --short --branch` shows changes, stop and tell the user to commit or stash first.
- Tell the user that the rewrite also removes human co-authors, and name each one that Context shows.
- Tell the user that the committer of every rewritten commit becomes the local git identity, also on merge commits made on GitHub. The committer date stays the same.
- Warn that commits which are already pushed need a force-push, and that anyone else who has the branch must reset.
- Proceed only after the user confirms.

## Commands to execute

### 1. Check the scope

`HEAD~N` exists only when N is smaller than the first-parent count in Context. When N is equal to or larger than that count, tell the user to use `all`.

### 2. Create a backup

The name has no `/`, because git cannot create `backup/<name>` when a branch named `backup` exists:

```bash
git branch "backup-$(git branch --show-current | tr / -)-$(date +%Y%m%d%H%M%S)" HEAD
```

Note the backup name for the verify step. To recover, run `git reset --hard <backup>`.

### 3. Rewrite

Replace `<scope>` with `--root` when `$count` is `all`, or with `HEAD~$count` when it is a number:

```bash
GIT_SEQUENCE_EDITOR=true git rebase -i --rebase-merges <scope> --exec 'dir="$(git rev-parse --git-path rebase-merge)" && orig="$(tail -n 2 "$dir/done" | head -n 1 | grep -oE "[0-9a-f]{40,}" | head -n 1)" && msg="$dir/attribution-msg" && git log -1 --format=%B > "$msg" && perl -0777 -i -pe "s/^((co-author[a-z-]*|assisted-by|claude-session|amp-thread-id|agent-logs-url|made-with):|[^\x00-\x7f]+ *generated with )[^\n]*\n?//gim" "$msg" && GIT_COMMITTER_DATE="$(git log -1 --format=%cI "$orig")" git commit -q --amend --author="$author" -F "$msg"'
```

Run it in one Bash call, with the text as written. The verify step repeats the pattern, so change both together. To keep the trailers, remove the `msg=`, `git log -1 --format=%B`, and `perl` steps, and replace `-F "$msg"` with `--no-edit`.

If the rebase stops on a conflict, run `git rebase --abort` and report the commit to the user. A merge that had a manual conflict resolution can cause this, because `--rebase-merges` merges again and does not keep the resolution.

If you must change the command, keep these properties:

- The exec stays on one line: git rejects a newline in it.
- The second-to-last line of `done` holds the hash of the original commit, which gives the committer date.
- The pattern has no literal co-author trailer key, because a hook blocks it. dcg blocks `git filter-branch` and output piped into `perl`, so the message goes through a file.

### 4. Verify

1. Run `git diff <backup> HEAD`. It must print nothing. If it prints a diff, report it and recover from the backup.
2. Show the log again with the Context format: `git log --graph --format='%h %an <%ae> | %cn <%ce> | %s | %(trailers:only,unfold,separator=; )' -15`.
3. When the attribution lines were removed, this must print nothing. Use `HEAD` as `<range>` for `all`, and `HEAD~$count..HEAD` for a number:

   ```bash
   git log --oneline -i -P --grep='^((co-author[a-z-]*|assisted-by|claude-session|amp-thread-id|agent-logs-url|made-with):|[^\x00-\x7f]+ *generated with )' <range>
   ```

### 5. Push

The push is a separate step. If `git status --short --branch` in Context shows an upstream, give the exact command, for example `git push --force-with-lease origin <branch>`, and ask before you run it. Warn that branch protection on the default branch can reject a force-push. If the branch has no upstream, the rewrite is complete.
