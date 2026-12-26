---
allowed-tools: Bash(wt list:*), Bash(wt step prune:*), Bash(git branch -vv), Bash(git worktree list:*), Bash(git -C * status:*)
description: Remove git worktrees and branches that are merged into the default branch with worktrunk, then ask about [gone] branches that are not merged. For branch-only cleanup use /git:branches:cleanup.
disable-model-invocation: true
---

## Your Task

Remove the worktrees whose changes are all in the default branch, with their branches. Then ask about the worktrees that stay but whose remote branch is `[gone]`. For branches without worktrees, use `/git:branches:cleanup` instead.

## Commands to Execute

1. **Preview**

   ```bash
   wt step prune --dry-run
   ```

   `wt` skips worktrees with uncommitted changes, locked worktrees, and worktrees younger than 1 day. It also lists merged branches without a worktree. Show the candidates and ask the user to confirm. If there are none, go to step 3.

2. **Remove**

   ```bash
   wt step prune --foreground
   ```

   The `pre-remove` hook keeps a worktree that has ignored files which the main folder does not have, such as a changed `.env`. In that case `wt` exits with an error after it removed the others. Never add `--no-hooks` by yourself.

3. **Ask about each worktree that stays**

   Run `git branch -vv` and `git worktree list`. For each worktree that the hook kept, or whose branch is `[gone]`, show what it still holds: the ignored files, `git -C <worktree> status --short`, and commits that are not in the default branch. Ask the user to move it with `/git:worktrees:move`, delete it, or keep it. Only for a worktree that the user chooses to delete, run `wt remove --force -D --no-hooks <branch>`.

## Expected Behavior

Report which worktrees and branches were removed, and which were kept and why. If nothing qualifies, report that no cleanup was needed.
