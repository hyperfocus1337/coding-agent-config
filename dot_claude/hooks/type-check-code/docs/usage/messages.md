# Messages

## What the model sees

For each checker that failed, the model gets its output (stdout, then stderr) and then the advice line of the checker. After `tsc`:

```text
Type check failed. Fix the errors above, rerun the relevant checks, then stop. Report any remaining failures.
```

After `pyrefly`:

```text
Type check failed. For missing imports, first verify the project configuration, import roots, and Python environment used by Pyrefly before changing imports. Use the project's existing dependency and environment setup. Do not suppress diagnostics or weaken checking to obtain a pass. Fix the cause, rerun the check, then stop. Report any remaining failures.
```

`command.ts` uses these exit codes:

- **0:** no errors, a skip, or a stop that the loop guard lets pass. The hook prints nothing, or a `systemMessage` with the coverage notices.
- **1:** a bad payload. The stop is not blocked.
- **2:** a checker found errors. The stop is blocked, except when Claude Code reads the errors as a missing hook, see [Failure behavior](failures.md).

## What you see

- **pi:** the message with the errors shows in the transcript.
- **Claude Code and Codex:** when `node` cannot run `.ts` files, the `SessionStart` check gives a warning once for each session. See [A missing `node` gives a warning](../../../README.md#shared-conventions).
