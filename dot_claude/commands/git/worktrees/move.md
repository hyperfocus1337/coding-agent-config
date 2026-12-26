---
allowed-tools: Bash(git worktree list:*)
argument-hint: <worktree>
description: Move all changes of a git worktree to the main folder as uncommitted work, with the ignored files such as .env, then remove the worktree.
disable-model-invocation: true
---

## Context

- Worktrees: !`git worktree list`

## Your task

Help the user move the worktree `$ARGUMENTS` to the main folder, the first entry of the list. The script `move-worktree.py` does the work. The user starts it, because it reads files that deny rules can keep from you, such as `.env`. Never run it yourself, and never move those files in another way.

1. **Pick the worktree.** Match the argument with the folder name, branch, or path of a linked worktree. If there is no argument and one linked worktree, use that one. Otherwise ask which one.
2. **Preview.** Tell the user to stop a dev server that runs in the worktree, and to run this line from the main folder. Fill in the name, and put it in quotes if it has spaces:

   ```sh
   ! python3 ~/.claude/commands/git/worktrees/scripts/move/move-worktree.py <worktree>
   ```

   The preview writes nothing. It shows file names and `.env` key names, never contents or values.

3. **Resolve conflicts.** If the output has conflicts, explain each one and how to resolve it. For a changed file that git does not ignore, offer to edit it in the worktree so that its change fits the version in main. For an ignored file, the user picks the version to keep: `--discard <path>` leaves the file of the worktree behind, and the removal deletes it. For a `.env` key with two values, the user makes the values equal in both files.
4. **Move.** Give the user the same line with `--move` added. The script checks every file before it removes the worktree, and deletes the branch only if it has no commits of its own.
5. **Report.** When the user has run it, report from its output what moved, what was deleted with the worktree, whether the branch stays, and each `WARNING` line. If the check failed, the worktree is still there: say so, and do not remove it.
