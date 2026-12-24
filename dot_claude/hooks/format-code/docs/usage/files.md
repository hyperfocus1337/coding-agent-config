# Files that format-code formats

The hook runs after each Write, Edit, and Bash call. It runs also after a call that failed, because a failed Bash command can still write a file. It formats these files:

- **Write and Edit:** the file that the call names.
- **Bash:** each file with an extension of the [formatter table](../../README.md) that changed during the call, see [Files of a Bash call](#files-of-a-bash-call).
- **omp:** `omp.ts` also formats each file of an edit of more than one file, and each file of an `ast_edit` that the omp command `resolve` applies. It treats the code of an `eval` call as a Bash command. A leading `@` in a path counts as part of the name, except before `/` and `~/`, as in omp. pi always removes it.
- **Codex `apply_patch`:** `apply-patch.ts` runs `command.ts` once for each file in the patch, as a Write.

## Files of a Bash call

The sweep in [`sweep.ts`](../../sweep.ts) looks at these files:

- The paths that the command text names.
- The changed and untracked files that git reports in the repository of the session cwd, of each absolute path in the command, and of each repository inside them.
- The files of the last commit, when the command commits.

A file counts only if it changed after the call started, so a file that the command only read stays as it is. In Codex, a file counts if it changed in the last 120 s. [The Bash sweep](../internals/implementation.md#the-bash-sweep) gives the details.

oxfmt takes only `.md` and `.markdown` from a Bash call, see [Bash: Markdown only](../formatters/oxfmt.md#bash-markdown-only).

## Files that the hook skips

The hook skips these paths, with no output:

- A path that is not an existing file with an extension from that table.
- A path under `/tmp`, `/var/tmp`, or `$TMPDIR`, because the scratchpad of the agent is there.
- A file whose formatter the session or the repository turns off, see [Settings](settings.md).
- An Org file with no line that starts with `|`, see [Files without tables](../formatters/org-tables.md#files-without-tables).
- An Org file whose path holds a newline.
- A file that `.prettierignore` lists, for oxfmt, and a Python file that the `exclude` list of the ruff config holds, see [ruff format](../formatters/ruff.md).

## Files that the hook misses

The hook misses a file that git ignores and the command does not name, for example one that a script writes. It misses an OpenTofu `.tofu` file, because `terraform fmt` refuses that extension. It also misses a shell script with no extension, such as a file with only a `#!/bin/sh` line, and a file in another repository that the command reaches only by a relative path, or by a path that starts with `~` or a variable. A command that moves to the background can write a file after the sweep, and the hook misses that write.
