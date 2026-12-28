---
allowed-tools: Bash(git fetch:*), Bash(git branch:*), Bash(git rev-parse:*), Bash(python3 */.claude/commands/git/branches/scripts/survey-branches.py), AskUserQuestion
description: Survey local and origin branches that are merged, and local branches whose remote is gone, then delete the branches the user confirms.
disable-model-invocation: true
---

## Your task

Delete three classes of dead branch, after the user confirms them:

1. **Merged**: a local branch that the default branch (`main` or `master`) contains, or whose tip is the head of a merged PR of that branch.
2. **Stale**: a local branch that tracked a remote branch which is now deleted, without proof of a merge.
3. **Remote**: a branch on `origin` whose PR is merged.

Also offer to turn on the GitHub setting that deletes a branch when its PR is merged.

## Safety

- Keep every branch that has an open PR, or that is the base of one. A merged branch is a candidate even if a session still uses it.
- Delete a branch or change the setting only after the overview, and only when the user confirms it. If the user does not answer, change nothing.
- `git branch -D` makes the unmerged commits of a stale branch unreachable. Recover them with `git reflog` or `git fsck --lost-found`.

## Commands to execute

1. **Prune the stale remote-tracking refs**

   The `[gone]` status is accurate only after this command runs. If it fails, report the error and stop.

   ```bash
   git fetch --prune
   ```

2. **Survey every branch**

   The script changes nothing. It prints one tab-separated line for each branch. The fields of a `MERGED`, `STALE`, or `REMOTE` line are: class, branch, flag, full tip SHA, unmerged commits, last commit. The fields of a `KEEP` line are: class, branch, reason.

   ```bash
   python3 ~/.claude/commands/git/branches/scripts/survey-branches.py
   ```

   `prs=unknown` means that `gh` failed or that no default branch exists. The survey then has no remote candidates and possibly cannot see open PRs. Tell the user. A missing `repo=` line means that `gh` could not read the setting: do not ask about it.

3. **Show the overview and ask for confirmation**

   If a line is `MERGED`, `STALE`, or `REMOTE`, print one markdown table of the deletion candidates. Use this column order, and shorten the tip to 7 characters:

   | Branch | Class | Flag | Tip commit | Unmerged commits | Last commit |
   | ------ | ----- | ---- | ---------- | ---------------- | ----------- |

   Above the table, state:

   - The number of candidates in each class.
   - For each stale branch with a nonzero unmerged count: the commits can exist only in this clone, and `-D` makes them unreachable.
   - For a merged or remote branch with a nonzero count: the tip is the head of a merged PR, but the base does not contain these commits. A squash merge or a rebase merge causes this.

   Make one `AskUserQuestion` call with each question that applies:

   | Question        | Ask when                                                              | Options                                             |
   | --------------- | --------------------------------------------------------------------- | --------------------------------------------------- |
   | Local branches  | A line is `MERGED` or `STALE`                                         | `Delete all`, `Merged only`, `Stale only`, `Cancel` |
   | Remote branches | A line is `REMOTE`                                                    | `Delete all`, `Cancel`                              |
   | Auto-delete     | The survey printed `deleteBranchOnMerge=false` and `permission=ADMIN` | `Turn on`, `Leave off`                              |

   The user can name a subset through `Other`. Keep every branch that the user does not name. If no question applies, report the kept branches with the reason for each, then stop.

4. **Apply only the approved changes**

   Run the survey of step 2 again, because a PR can open or a branch can move while the user decides. Keep and report each approved branch whose line now has another class, flag, or tip, or is missing. Never add a branch that the user did not approve.

   Take the literal branch names, flags, and full tip SHAs from the approved rows. Omit a command that has no approved branch.

   ```bash
   git branch -d <approved branches with flag -d>
   test "$(git rev-parse refs/heads/<branch>)" = <full sha> && git branch -D <branch>
   git push --force-with-lease=refs/heads/<branch>:<full sha> origin :refs/heads/<branch>
   gh repo edit <repo> --delete-branch-on-merge
   ```

   Run one `-D` line for each approved branch with that flag, and one `git push` for each approved remote branch, with the name without `origin/`. The `test` and the lease stop the deletion if the branch moved after the survey: keep that branch and report it. `<repo>` is the `repo=` value of the survey.

   `git branch` fails for a branch that has a worktree: direct the user to `/git:worktrees:cleanup`. If a guard such as `dcg` blocks a command, show the user the approval command that it prints. Do not reword the blocked command.

5. **Report**

   Report each class separately, with the line that git prints for each deletion. Then report the setting if it changed, and list the kept branches with the reason for each.

## Detection limit

Without a merged PR on GitHub, the survey reports a squash-merged or rebase-merged branch as `not merged`, because its commits are not ancestors of the base. To delete that branch, use `-D` after the user decides.
