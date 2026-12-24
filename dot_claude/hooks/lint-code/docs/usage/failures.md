# Failure behavior

The stop hook fails open: a failure lets the stop pass. The explicit [repository check](repository-check.md) fails closed: without `--changed`, each coverage notice makes it exit 1.

- **Slow linter:** the hook stops a program after 30 seconds and gives a coverage notice for it. A linter behind a wrapper script can run on until its work is done, but the hook does not wait for it.
- **Slow hook:** the configuration of Claude Code and Codex stops `command.ts` after 60 seconds, which can end a large changed-file check before it reports. Use the explicit command for a broad check without that limit.
- **omp:** omp stops waiting for the hook after 30 seconds, and the result is then lost. omp 19.6.1 also drops a result that asks for no correction. So in omp you do not see the final report, or a coverage notice that comes without errors.
- **Missing linter:** a linter that cannot start gives a coverage notice, and the hook skips its files.
- **File that the hook cannot read:** a coverage notice, and the other files keep their findings.
- **Bad payload:** `command.ts` exits 1, which does not block the stop.
- **Missing `node`:** the hook does not run in Claude Code and Codex. The `SessionStart` check gives a warning once for each session.
