# Failure behavior

The hook fails open: a failure never stops the commit.

- **No `node` on `PATH`:** the command exits 0. The commit continues with no output.
- **A failed run of `main.ts`**, for example with a `node` older than 23.6: `|| true` keeps the commit going. The command does not drop the stderr of `node`, so its error text can show in the commit output.
- **A formatter that hangs:** the hook stops the format run and each process that it started after 30 s. The commit takes all files as staged. A file that a formatter already changed then shows as modified in `git status`.
- **A formatter that passes its own limit in `format-code`**, or a failed run of `format-code`: the commit takes all files as staged, because the formatter can leave a file that is written in part. That file stays in the working tree, so look at `git status` after such a commit.
- **A stopped commit**, for example with SIGKILL to the process group of git: the formatters stop too.
- **A failed `git add`**, for example because another process holds `index.lock` for more than 2 s: the commit takes the files as staged, with no output. The formatted files show as modified in `git status`. The hook waits only for a held lock, and only with a git that prints English messages.
- **A change while the hook waits for the lock:** a file that gets a later edit or a new staged version stays as staged.
- **An older git:** git ignores the `hook.*` entries and shows no error.
- **A skipped file:** the commit takes the file as staged. The amend hint of the formatters stays as the fallback for it.
