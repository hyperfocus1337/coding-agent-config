# Failure behavior

The hook fails open in every agent: a failure lets the stop pass, so a broken check never keeps the agent working.

- **Bad payload:** `command.ts` exits 1, which does not block.
- **Slow checker:** `io.ts` stops a checker after 50 s, and the hook gives a coverage notice for that checker. The notice does not block the stop: Claude Code and Codex show it as a `systemMessage`, or after the errors of the other checker, and pi adds it to the context without a new turn. omp drops a notice that comes without errors. The other checker still reports.
- **Slow checker in omp:** omp stops waiting for a `session_stop` handler after 30 s, before the 50 s limit. The errors and the notices of both checkers are then lost, and the stop passes.
- **Checker behind a wrapper script:** the 50 s limit stops the wrapper and the hook goes on, but a program that the wrapper started can run on until its work is done.
- **Slow hook:** each agent stops `command.ts` after 60 s, which does not block either.
- **Errors that Claude Code reads as a missing hook:** Claude Code can take exit code 2 for a hook script that does not exist. In 2.1.333 it did so for pyrefly errors with `Cannot find module`: it showed `Hook script appears to be missing`, and the stop passed.
- **Missing checker or `node`:** the hook skips that checker, or the whole check, with no output.
- **Error in `pi.ts` or `omp.ts`:** each adapter catches its own errors and starts no run.
