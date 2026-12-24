# Failure behavior

The hook fails open: no failure blocks or changes a tool call, and you see no message.

- **Mod and `pi.ts`:** each step catches its own errors and drops them.
- **`command.ts`:** always exits 0 and prints nothing.
- **No `node` on `PATH`:** the Codex entries and the Claude Code `REPL` entries exit 0, and the `SessionStart` check of each agent gives a warning.
- **Failed snapshot:** the hook skips that repo.
- **A path that git cannot add:** the snapshot leaves out that path and keeps the rest of the repo. Examples are a file that git cannot read and a nested repo with no commit.
- **Failed patch diff:** the hook keeps the paths, with an empty line.
