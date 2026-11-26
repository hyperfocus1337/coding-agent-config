# Hooks

Each hook in [`dot_claude/hooks/`](../../dot_claude/hooks/README.md) has one TypeScript core, `core.ts`, that 4 agents share through 3 adapters. A hook with code for omp only also has an `omp.ts`, see [omp code](authoring.md#omp-code). The hook README lists the hooks and the contracts they keep. These documents give the design behind them.

| Agent       | Adapter             | Runs as                        | Loaded by                                                                   |
| ----------- | ------------------- | ------------------------------ | --------------------------------------------------------------------------- |
| Claude Code | `hooks/register.ts` | A mod, in process              | `CLAUDE_CODE_PLUGIN_DIRS` in `dot_claude/modify_private_settings.json.tmpl` |
| pi          | `pi.ts`             | An extension, in process       | `extensions` in `dot_pi/agent/modify_settings.json`                         |
| omp         | `pi.ts`, `omp.ts`   | An extension, in process       | `extensions` in `dot_omp/private_agent/private_config.yml`                  |
| Codex       | `command.ts`        | A command hook, one Node start | `dot_codex/modify_hooks.json`                                               |

Two hooks also run `command.ts` in Claude Code, as a command hook in `modify_private_settings.json.tmpl`: `lint-code` and `type-check-code`. The mod API cannot do what they need, see [`decisions.md`](decisions.md). Three hooks are not agent hooks, but git hooks in [`dot_config/git/hooks/`](../../dot_config/git/hooks/), set in `~/.config/git/config`: `format-staged-files` runs the `command.ts` of the formatter hooks, and `block-secret-commits` and `block-commit-attribution` block a commit.

| File                                    | Read it when                                          |
| --------------------------------------- | ----------------------------------------------------- |
| [`authoring.md`](authoring.md)          | You add a hook or change an adapter                   |
| [`platforms.md`](platforms.md)          | You must know if an agent's hook API can do a thing   |
| [`decisions.md`](decisions.md)          | You want to change the design, and must know the why  |
| [`gaps.md`](gaps.md)                    | You must know what a hook does not cover yet          |
| [`ideas.md`](ideas.md)                  | You want to add a hook and must know what is proposed |
| [`performance/`](performance/README.md) | You must know how long a hook takes per call          |

Related research:

- [`research/hooks/event-scoping.md`](../research/hooks/event-scoping.md): which event each format, lint, and type-check hook uses.
- [`research/hooks/hook-scoping.md`](../research/hooks/hook-scoping.md): whether each hook attaches to the right event and tool names in Claude Code, pi, omp, and Codex.
- [`agents/codex.md`](../agents/codex.md#hooks): how Codex runs the hooks, `apply-patch.ts`, and hook trust.
