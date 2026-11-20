# Staging scripts

[`stage-replace.py`](stage-replace.py) is the Python 3 staging helper for the partial-file step of [`/git:commit:conversation`](../../conversation.md), `multiple`, `split`, and `task`, and of [`/git:commit:parallel`](../../parallel.md), which sets `GIT_INDEX_FILE` to its private index. It applies text replacements to the staged version of one file and writes the result to the index. It never writes the working tree.

```sh
python3 "$HOME/.claude/commands/git/commit/scripts/stage/stage-replace.py" [-C <repo>] <path> '<old text>' '<new text>'
```

Give one more pair per replacement. The helper stops with an error, and leaves the index as it was, in these cases:

- An old text does not occur exactly once in the staged version.
- A new text is not in the working file. This check catches a typing error only: the staged diff remains the check of the result.
- The path is not in the index, it has a merge conflict, or it is a symlink or a submodule.

Run the checks from the repository root:

```sh
ruff check --no-cache dot_claude/commands/git/commit/scripts/stage/stage-replace.py dot_claude/commands/git/commit/scripts/stage/test/test-stage-replace.py
python3 -B dot_claude/commands/git/commit/scripts/stage/test/test-stage-replace.py
```
