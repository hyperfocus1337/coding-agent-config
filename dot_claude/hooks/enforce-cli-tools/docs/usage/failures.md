# Failure behavior

The hook fails open in every agent, so a broken hook never blocks work:

- **Claude Code:** Claude Code skips a mod hook that throws, and the call runs.
- **pi and omp:** `pi.ts` catches its own errors, because pi blocks a call when a handler throws.
- **Codex:** `command.ts` exits 1 on a bad payload, and the call runs. The Codex entry starts with `command -v node || exit 0`, so a machine without Node is not blocked.
- **Missing rules:** if the `rules` file is missing or empty, the hook allows everything, so a half-deployed config never blocks work.
