# block-commit-attribution architecture

The parts of the hook and the order in which they run. [`implementation.md`](implementation.md) gives the reason for the design.

## Steps of a run

[`dot_config/git/config`](../../../../config) sets the hook in `~/.config/git/config`:

```ini
[hook "block-commit-attribution"]
	event = commit-msg
	command = "command -v node >/dev/null || { echo '...' >&2; exit 1; }; NODE_COMPILE_CACHE=\"$HOME/.cache/node-compile-cache\" node \"$HOME/.config/git/hooks/block-commit-attribution/main.ts\""
```

Git adds the path of the message file after the command, so `node` must be the last command.

1. `main.ts` exits 0 at once when no agent variable is set.
2. It reads the message file and tests each line for the trailer.
3. It reads the author and the committer with `git var` and tests the email addresses.
4. If a test matches, the hook writes the block message to stderr and exits 1. Git then stops the commit.

## Files

| File                          | Deployed to `~/.config/git/hooks/block-commit-attribution/` | Role                                 |
| ----------------------------- | ----------------------------------------------------------- | ------------------------------------ |
| `main.ts`                     | Yes                                                         | The hook                             |
| `README.md`, `docs/`, `test/` | No                                                          | Kept in the repo by `.chezmoiignore` |
