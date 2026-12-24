# Failure behavior

The hook fails open in every agent: a failure lets the stop pass, so a broken check never keeps the agent working.

- **Bad payload:** `command.ts` exits 1, which does not block.
- **Slow checker:** `io.ts` stops a checker after 50 s, and the hook gives a coverage notice for that checker. The notice does not block the stop: Claude Code and Codex show it as a `systemMessage`, or after the errors of the other checker, and pi and omp add it to the context without a new turn. The other checker still reports.
- **Slow hook:** each agent stops `command.ts` after 60 s, which does not block either.
- **Missing checker or `node`:** the hook skips that checker, or the whole check, with no output.
- **Error in `pi.ts` or `omp.ts`:** each adapter catches its own errors and starts no run.
