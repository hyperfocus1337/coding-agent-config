# block-destructive-commands tests

Run the check from the hook folder. `just hooks-check` also runs it.

```sh
node test/check.ts
```

The check tests `core.ts` with stub dcg results, `io.ts` with stub dcg scripts, `guard.sh` and `freehand.ts` with a stub binary, and `pi.ts` with a stub pi. It checks session, repository, and global toggles, repository precedence, invalid values, and shell payload preservation, blocking exit codes, missing binaries, invalid JSON, and internal timeouts. It also checks which denials are confirmable, the retry state, and in each permission mode the first denial and the `--ask` rewrite on a retry. It runs `dot_codex/modify_hooks.json` and checks that this guard, and no other Codex hook, has `onFailure: "block"`. The last group runs the installed `~/.local/bin/dcg` on `git reset --hard HEAD~1`, on `ls -la`, on a payload over the size limit of dcg, on a payload that is not JSON, and through the pi dialog, and is skipped when the binary is missing.

[`env-commands.ts`](../../test/env-commands.ts) lists the commands that the [`local.env_files`](../../../../../dot_config/dcg/README.md#custom-packs) pack must block and allow. The check runs each one through the installed dcg with the pack of this repository. When you change the pack, add the command to this list first.
