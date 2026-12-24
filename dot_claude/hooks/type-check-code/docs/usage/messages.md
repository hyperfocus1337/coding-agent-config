# Messages

## What the model sees

For each checker that failed, the model gets its output (stdout, then stderr) and then the advice line of the checker. When `tsc` fails in more than one project, the outputs come one after the other, with one advice line. After `tsc`:

```text
Type check failed. Fix the errors above, rerun the relevant checks, then stop. Report any remaining failures.
```

After `pyrefly`:

```text
Type check failed. For missing imports, first verify the project configuration, import roots, and Python environment used by Pyrefly before changing imports. Use the project's existing dependency and environment setup. Do not suppress diagnostics or weaken checking to obtain a pass. Fix the cause, rerun the check, then stop. Report any remaining failures.
```

After `go vet`:

```text
Go check failed. The paths above are relative to the folder of the go.mod file. Fix the errors, run go vet ./... in that folder again, then stop. Report any remaining failures.
```

`command.ts` uses these exit codes:

- **0 with a block:** a checker found errors. The hook prints `{"decision":"block","reason":"<errors>"}` on stdout, and the stop is blocked. [Why not exit code 2](../internals/implementation.md#why-a-json-block-and-not-exit-code-2) gives the reason.
- **0 without a block:** no errors, a skip, or a stop that the loop guard lets pass. The hook prints nothing, or a `systemMessage` with the coverage notices.
- **1:** a bad payload. The stop is not blocked.

## What you see

- **pi:** the message with the errors shows in the transcript.
- **Claude Code and Codex:** when `node` cannot run `.ts` files, the `SessionStart` check gives a warning once for each session. See [A missing `node` gives a warning](../../../README.md#shared-conventions).
