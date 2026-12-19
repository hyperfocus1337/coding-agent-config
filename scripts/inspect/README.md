# inspect

These scripts check the deployed state and real agent sessions, not the source files in this repository. The checks of the source files are in [`scripts/check/`](../check/README.md).

| Folder                      | What it does                                                                                                         | Recipes                                                       |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| [`stale/`](stale/README.md) | Reports the files that a rename or a move left behind in the directories that chezmoi manages under an agent home.   | `just stale`, `just clean-stale`                              |
| [`hooks/`](hooks/README.md) | Tests the code mode support of `format-code` in one real session, and measures the run time of each TypeScript hook. | `just hooks-e2e`, `just hooks-perf`, `just hooks-perf-render` |
