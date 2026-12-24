# Files that lint-prose checks

The hook runs after a Write or an Edit on the file that the call names, and after a shell command on the prose files that it changed. The [README](../../README.md#what-it-checks) lists the file extensions.

Vale reads only the prose. It skips frontmatter, Org keyword lines, headings, code, `<script>`, and `<pre>`. [`docs/internals/implementation.md`](../internals/implementation.md#what-each-format-counts) lists what each format counts.

## Files that the hook skips

The hook skips these calls and files:

- A denied call, and a failed Write or Edit, because the call wrote nothing. A failed shell command can have written files, so the hook checks it.
- A file under `/tmp`, `/var/tmp`, or `$TMPDIR`.
- A symlink to a file that the hook skips for its folder or for the git config of its repository.
- A file with an extension that is not in the table of the README, and a path that is not a file.
- A file that a shell command changed but does not name, for example through a glob such as `sed -i … *.md`. See [Shell calls](#shell-calls).

## Shell calls

A shell command names no file that it writes, and a file that it names can be a file that it only reads. So for a shell call, the hook takes the files from the log of [`track-session-changes`](../../../track-session-changes/README.md), which compares a git snapshot before and after the call. These tools count as shell calls:

| Agent       | Tools             |
| ----------- | ----------------- |
| Claude Code | `Bash`            |
| pi          | `bash`            |
| omp         | `bash` and `eval` |
| Codex       | `Bash`            |

The hook lints a file of the log when all of these are true:

- The log line has the tool of the call, and status `A` or `M`.
- The call of the log line ended at or after the start of this call.
- The command text names the basename of the file, for example `testing.org`. The snapshot also logs a file that another process changed during the call, and this check drops most of those files.

The log must be written before the hook reads it. [Hook order](../internals/implementation.md#hook-order) tells how each agent gets this order.

## Only the changed paragraphs

A paragraph counts as changed when it holds a line that git reports as changed against `HEAD`. So after an unrelated change, the hook does not report an old long paragraph elsewhere in the file. The change can come from an earlier call or from another session, as long as it is not committed. To find and fix the old alerts that the hook does not report, run `/prose-cleanup`.

When there is nothing to compare against, the hook reports every alert in the file. This occurs in these cases:

- The file is outside git.
- The file is untracked, also when git ignores it.
- The repository has no commit yet.
