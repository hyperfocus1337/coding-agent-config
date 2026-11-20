# check

These scripts check the source files in this repository. The checks of the deployed state and of real agent sessions are in [`scripts/inspect/`](../inspect/README.md).

| Script                                                         | Recipe or caller                                                    | Does                                                                                                                                                               |
| -------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`changed.sh`](changed.sh)                                     | `just check-changed`                                                | Lints the changed and untracked files with lint-code, Vale, and `oxfmt --check`.                                                                                   |
| [`hooks/check.sh`](hooks/check.sh)                             | `just hooks-check`                                                  | Type-checks the TypeScript hooks and their tests, validates each mod, and runs each `test/check.ts`.                                                               |
| [`hooks/check-changed-hooks.sh`](hooks/check-changed-hooks.sh) | Stop hook in [`.claude/settings.json`](../../.claude/settings.json) | Runs the `test/check.ts` of each hook folder with uncommitted changes. [`hooks/test/check-changed-hooks.sh`](hooks/test/check-changed-hooks.sh) is its self-check. |
| [`pi/check.sh`](pi/check.sh)                                   | `just pi-check`                                                     | Type-checks the pi extensions and runs their self-checks.                                                                                                          |
| [`pi/package.sh`](pi/package.sh)                               | `hooks/check.sh`, `pi/check.sh`                                     | Prints the directory of the installed pi package, which holds the pi types.                                                                                        |

[`hooks/package.json`](hooks/package.json) pins the `@types/node` that both type-checks use.
