# Settings

The hook has no config file. The 50 s limit for all programs of one check is fixed in [`io.ts`](../../io.ts), below the 60 s `timeout` of the Claude Code and Codex entries.

| Scope          | The whole hook                             | One checker                                                                                                                   |
| -------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Until you quit | `/toggle-hook type-check-code`             | `/toggle-hook type-check-code.tsc`, `type-check-code.pyrefly`, or `type-check-code.go-vet`                                    |
| One repository | `/toggle-hook --repo type-check-code`      | `/toggle-hook --repo type-check-code.tsc`                                                                                     |
| Git config key | `agent-hook.type-check-code.enabled false` | `agent-hook.type-check-code.tsc false`, `agent-hook.type-check-code.pyrefly false`, `agent-hook.type-check-code.go-vet false` |

[`/toggle-hook`](../../../toggle-hook/README.md) changes `AGENT_HOOKS_DISABLE` in the running agent of Claude Code, pi, and omp. In Codex, set the variable at launch, or run the `git config` command in your own terminal. Outside git, or with a value that is not a boolean, the hook and each checker stay on. The dcg pack `local.agent_hook` blocks an agent command that writes these keys.

`agent-hook.type-check-code.tsc-external-code true` lets `tsc` run the content mappers of a project. It is off by default, see [Content mappers](../checkers/tsc.md#content-mappers).

To turn the hook off for good, remove its entry from the file in the "Loaded by" column of the [adapter table](../internals/architecture.md#adapters). The pyrefly configuration at the repository root sets which files pyrefly checks, and each `tsconfig.json` sets the files of `tsc` in its project.
