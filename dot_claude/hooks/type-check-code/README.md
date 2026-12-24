# type-check-code

Runs the type checkers once on each project with a changed file, when the agent stops, and gives the errors to the model, so that the model fixes them. It works in Claude Code, pi, omp, and Codex.

| Checker   | Module                              | Starts when git reports a changed                                                             | Runs from the root                  |
| --------- | ----------------------------------- | --------------------------------------------------------------------------------------------- | ----------------------------------- |
| `tsc`     | [`tsc.ts`](checkers/tsc.ts)         | `.ts`, `.tsx`, `.mts`, or `.cts` file with a `tsconfig.json` in its folder or a parent folder | `tsc --noEmit` on each such project |
| `pyrefly` | [`pyrefly.ts`](checkers/pyrefly.ts) | `.py` file                                                                                    | `pyrefly check`                     |
| `go-vet`  | [`go-vet.ts`](checkers/go-vet.ts)   | `.go` file with a `go.mod` in its folder or a parent folder                                   | `go vet ./...` on each such module  |

A checker starts only when git reports a changed file with one of its extensions, but it then checks the whole project. So an error from before the session also counts. [When the hook checks](docs/usage/checks.md) gives the full rules.

## Requirements

- **`tsc`:** it usually comes from the `typescript` dev dependency of each project. The hook runs the `tsc` in the nearest `node_modules`, or else the one on `PATH`, and skips the check when there is none. See [tsc](docs/checkers/tsc.md).
- **`pyrefly`:** install it with `uv tool install pyrefly`. The hook skips it when `pyrefly` is not on `PATH`. See [Python environment](docs/checkers/pyrefly.md#python-environment).
- **`go-vet`:** it needs `go` on `PATH`, 1.20 or later. The hook skips it when there is none. See [go vet](docs/checkers/go-vet.md).
- **`git`:** the hook asks git which files changed.
- **Node 23.6 or later:** `command.ts` needs it, because it runs `.ts` files without a flag. The Claude Code and Codex entries start with `command -v node || exit 0`, so a machine without Node is not blocked. pi and omp load `pi.ts` and `omp.ts` in their own runtime.
- **Codex trust:** Codex runs a hook only after you trust its entry. After a hook entry changes, trust the hooks again in the Codex TUI, on the host and in the devcontainer. See [`docs/agents/codex.md`](../../../docs/agents/codex.md#trust).

## What you see

The model gets the errors of each checker and one turn to fix them. The hook does not block the next stop, also when errors remain. See [Messages](docs/usage/messages.md).

When a checker is missing or too slow, the hook lets the stop pass. See [Failure behavior](docs/usage/failures.md).

## Turn it off

| Scope          | The hook                              | One checker                               |
| -------------- | ------------------------------------- | ----------------------------------------- |
| Session        | `/toggle-hook type-check-code`        | `/toggle-hook type-check-code.tsc`        |
| One repository | `/toggle-hook --repo type-check-code` | `/toggle-hook --repo type-check-code.tsc` |

Codex has no `/toggle-hook` command. [Settings](docs/usage/settings.md) gives the environment variable and the Git config keys.

## Docs

[`docs/README.md`](docs/README.md) lists all pages: usage, the checkers, and the technical pages for a person or an agent that changes the hook. Run the tests with `node test/check.ts`, see [testing](docs/internals/testing.md).
