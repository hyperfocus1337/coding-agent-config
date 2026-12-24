# block-destructive-commands tests

Run the check from the hook folder. `just hooks-check` also runs it.

```sh
node test/check.ts
```

```
node test/check.ts
```

from this folder, or `just hooks-check`. The check tests `core.ts` with stub dcg results, `io.ts` with stub dcg scripts, `guard.sh` and `freehand.ts` with a stub binary, and `pi.ts` with a stub pi. It checks session, repository, and global toggles, repository precedence, invalid values, and shell payload preservation, blocking exit codes, missing binaries, invalid JSON, and internal timeouts. It also checks which denials are confirmable, the retry state, and in each permission mode the first denial and the `--ask` rewrite on a retry. The last group runs the installed `~/.local/bin/dcg` on `git reset --hard HEAD~1`, on `ls -la`, and through the pi dialog, and is skipped when the binary is missing.
