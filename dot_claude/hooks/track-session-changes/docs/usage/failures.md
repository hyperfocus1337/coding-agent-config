# Failure behavior

The hook fails open: no failure blocks or changes a tool call, and you see no message.

- **Mod and `pi.ts`:** each step catches its own errors and drops them.
- **`command.ts`:** always exits 0 and prints nothing.
- **No `node` on `PATH`:** the Codex entries exit 0, and the `SessionStart` check of Codex gives a warning.
- **Failed snapshot:** the hook skips that repo.
- **Failed patch diff:** the hook keeps the paths, with an empty line.
