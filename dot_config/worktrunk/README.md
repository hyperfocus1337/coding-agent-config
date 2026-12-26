# Worktrunk

[`config.toml`](config.toml) is the user config of [worktrunk](https://worktrunk.dev) (`wt`), the CLI that creates, lists, merges, and removes git worktrees. chezmoi installs it at `~/.config/worktrunk/config.toml`.

| Setting                   | Effect                                                                                                                                                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `worktree-path`           | Puts worktrees in `.claude/worktrees/` of the repository, the folder that Claude Code also uses.                                                                                           |
| `pre-start.hide`          | Writes a `.gitignore` in that folder, so `git status` of the main folder does not show the worktrees.                                                                                      |
| `pre-start.copy`          | Copies the ignored files that `.worktreeinclude` of the repository names, such as `.env`. Without that file, it copies nothing.                                                            |
| `pre-remove.keep-ignored` | Stops a removal if the worktree has ignored files that the main folder does not have, or has in a different version, or `assume-unchanged` or `skip-worktree` files on disk. Skips caches. |

The `pre-remove` hook also runs for `wt remove --force`, `wt merge`, and `wt step prune`. `wt merge` has then already merged, and only the worktree stays. `--no-hooks` skips the check. The hook uses [`move-worktree.py`](../../dot_claude/commands/git/worktrees/scripts/move/README.md), so a removal fails if that script is not installed.

## Which command to use

| Task                                                  | Command                       |
| ----------------------------------------------------- | ----------------------------- |
| Create a worktree, or go to one                       | `wt switch [--create] <name>` |
| See all worktrees                                     | `wt list`                     |
| Commit the work, merge it to main, and clean up       | `wt merge`                    |
| Bring the work to main without a commit, and clean up | `/git:worktrees:move`         |
| Remove one worktree                                   | `wt remove <name>`            |
| Remove all merged worktrees                           | `/git:worktrees:cleanup`      |
