---
allowed-tools: Bash(git fetch:*), Bash(git branch:*), Bash(git for-each-ref:*), Bash(git symbolic-ref:*), Bash(git rev-parse:*), Bash(git rev-list:*), Bash(git merge-base:*), AskUserQuestion
description: Survey local branches whose remote is gone or that are merged into main or master, then delete the branches the user confirms.
disable-model-invocation: true
---

## Your task

Delete two classes of dead local branch, after the user confirms them:

1. **Stale**: the branch tracked a remote branch, and that remote branch is now deleted.
2. **Merged**: the branch never tracked a remote branch, and the default branch (`main` or `master`) contains it.

## Safety

- Change local refs only. Never delete a branch on a remote.
- Delete a branch only after the overview, and only when the user confirms it. If the user does not answer, delete nothing.
- `git branch -D` makes the unmerged commits of a stale branch unreachable. Recover them with `git reflog` or `git fsck --lost-found`.

## Commands to execute

1. **Prune the stale remote-tracking refs**

   The `[gone]` status is accurate only after this command runs.

   ```bash
   git fetch --prune
   ```

2. **Survey every local branch**

   Run the block as one command: the classification needs `base` and `current` in the same shell.

   ```bash
   default=$(git symbolic-ref --quiet --short refs/remotes/origin/HEAD)
   base=""
   for candidate in "${default#origin/}" main master; do
     [ -n "$candidate" ] || continue
     git rev-parse --verify --quiet "refs/heads/$candidate" >/dev/null && base=$candidate && break
   done
   current=$(git branch --show-current)
   echo "base=${base:-none found} current=${current:-detached HEAD}"

   git for-each-ref --format '%(refname:short)|%(upstream)|%(upstream:track)|%(objectname:short)|%(contents:subject)' refs/heads |
   while IFS='|' read -r branch upstream track sha subject; do
     case "$branch" in
       "$current" | "$base") printf 'KEEP\t%s\tcurrent or default branch\n' "$branch"; continue ;;
     esac
     ahead="?"
     [ -n "$base" ] && ahead=$(git rev-list --count "$base..$branch")
     if [ "$track" = "[gone]" ]; then
       printf 'STALE\t%s\t%s\t%s\t%s\n' "$branch" "$sha" "$ahead" "$subject"
     elif [ -n "$upstream" ]; then
       printf 'KEEP\t%s\tremote branch still exists\n' "$branch"
     elif [ -z "$base" ]; then
       printf 'KEEP\t%s\tno default branch to compare against\n' "$branch"
     elif git merge-base --is-ancestor "$branch" "$base"; then
       printf 'MERGED\t%s\t%s\t0\t%s\n' "$branch" "$sha" "$subject"
     else
       printf 'KEEP\t%s\tnot merged into %s, ahead by %s\n' "$branch" "$base" "$ahead"
     fi
   done
   ```

3. **Show the overview and ask for confirmation**

   If no line is `STALE` or `MERGED`, no cleanup is needed. Do not ask a question. Report the kept branches with the reason for each, then stop.

   For any other result, print one markdown table of the deletion candidates. Use this column order:

   | Branch | Class | Flag | Tip commit | Unmerged commits | Last commit |
   | ------ | ----- | ---- | ---------- | ---------------- | ----------- |

   Above the table, state:

   - The number of candidates in each class.
   - That the command deletes local refs and changes no remote branch.
   - For each stale branch with a nonzero unmerged count: the commits exist only in this clone, and `-D` makes them unreachable.

   Ask one question with `AskUserQuestion`. Give these options: `Delete all`, `Stale only`, `Merged only`, `Cancel`. The user can name a subset through `Other`. Keep every branch that the user does not name.

4. **Delete only the approved branches**

   Take the literal branch names from the approved rows. Do not run the survey again. Omit a command that has no approved branch.

   ```bash
   git branch -D <approved stale branches>
   git branch -d <approved merged branches>
   ```

   Use `-d` for a merged branch, because it checks the survey result a second time. Both commands fail for a branch that has a worktree: direct the user to `/git:worktrees:cleanup`.

5. **Report**

   Report the two classes separately, with the `Deleted branch X (was <sha>)` line that git prints for each deletion. Then list the kept branches with the reason for each.

## Detection limit

The survey reports a squash-merged or rebase-merged branch that never had a remote as `not merged`, because its commits are not ancestors of the base. To delete that branch, use `-D` after the user decides.
