# Failure behavior

The hook fails open: a failure never stops the commit.

- **No `node` on `PATH`:** the command exits 0. The commit continues with no output.
- **A failed run of `main.ts`**, for example with a `node` older than 23.6: `|| true` keeps the commit going. The command does not drop the stderr of `node`, so its error text can show in the commit output.
- **An older git:** git ignores the `hook.*` entries and shows no error.
- **A skipped file:** the commit takes the file as staged. The amend hint of the formatters stays as the fallback for it.
