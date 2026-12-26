# Move worktree script

[`move-worktree.py`](move-worktree.py) is the Python 3 helper for [`/git:worktrees:move`](../../move.md). The `pre-remove` hook of [worktrunk](../../../../../../dot_config/worktrunk/README.md) uses its `--ignored` option. Chezmoi installs it at `~/.claude/commands/git/worktrees/scripts/move/move-worktree.py`.

```sh
python3 ~/.claude/commands/git/worktrees/scripts/move/move-worktree.py <worktree> [--move | --ignored] [--discard <path>]
```

| Option             | Effect                                                                                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| none               | Shows what would move, and the conflicts. Writes nothing.                                                                                                           |
| `--move`           | Moves the changes, checks them, then removes the worktree. A conflict stops it before a write.                                                                      |
| `--ignored`        | Lists the ignored files that only this worktree has, and the `assume-unchanged` and `skip-worktree` files on disk, whose edits git hides. Exits 1 if there are any. |
| `--discard <path>` | Leaves an ignored file or folder behind, so the removal deletes it. Can occur more than once.                                                                       |

## What moves

- **Changes and new files:** they arrive in the main folder as uncommitted, unstaged work. This includes the commits of the branch that main does not have. In that case the branch stays.
- **Ignored files:** they are copied if the main folder does not have them. Caches that a tool can rebuild, such as `node_modules`, do not move. The `CACHES` list in the script names them.
- **`.env` and `.dev.vars` files:** if both folders have one, the script adds only the missing keys to the file in main. A key with two different values is a conflict, also when one file defines it twice.
- **Files that main also changed:** a three-way merge. An edit of the same lines is a conflict.

The script also stops for a file whose staged version differs from the file on disk, and for a symlink in main that leads into the worktree or that a write would follow.

The script prints file names and key names, never file contents or values.

## Checks

Run the checks from the repository root:

```sh
ruff check --no-cache dot_claude/commands/git/worktrees/scripts/move
python3 -B dot_claude/commands/git/worktrees/scripts/move/test/test-move-worktree.py
```
