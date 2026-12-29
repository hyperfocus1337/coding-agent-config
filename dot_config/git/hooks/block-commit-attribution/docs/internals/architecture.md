# block-commit-attribution architecture

The parts of the hook and the order in which they run. [`implementation.md`](implementation.md) gives the reason for the design.

## Steps of a run

[`dot_config/git/config`](../../../../config) sets the hook in `~/.config/git/config`:

```ini
[hook "block-commit-attribution"]
	event = commit-msg
	event = pre-push
	command = "command -v node >/dev/null || { echo '...' >&2; exit 1; }; NODE_COMPILE_CACHE=\"$HOME/.cache/node-compile-cache\" node \"$HOME/.config/git/hooks/block-commit-attribution/main.ts\""
```

Git adds the path of the message file, or the remote and its URL, after the command, so `node` must be the last command.

1. `main.ts` exits 0 at once when no agent variable is set.
2. With 2 arguments, it runs as `pre-push`: it reads the new commits with one `git log` and blocks when one names an agent. The steps below are for `commit-msg`.
3. It reads the message file and tests each line for the trailer.
4. It reads the author and the committer with `git var` and tests the email addresses.
5. If a test matches, the hook writes the block message to stderr and exits 1. Git then stops the commit.

## Files

| File                          | Deployed to `~/.config/git/hooks/block-commit-attribution/` | Role                                 |
| ----------------------------- | ----------------------------------------------------------- | ------------------------------------ |
| `main.ts`                     | Yes                                                         | The hook                             |
| `README.md`, `docs/`, `test/` | No                                                          | Kept in the repo by `.chezmoiignore` |
