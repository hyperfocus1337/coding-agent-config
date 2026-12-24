# Settings

The hook has no variables or config files. `AGENT_HOOKS_DISABLE` does not turn it off, because it is a guard, not an advisory hook. See [`toggle-hook`](../../../../../../dot_claude/hooks/toggle-hook/README.md).

- **One commit:** run the commit in your own terminal, outside an agent.
- **One repository:** run `git config hook.block-commit-attribution.enabled false` in the repository.

An agent cannot skip the hook with `git commit --no-verify` or `-n`, or turn it off with a `hook.block-commit-attribution.*` git config key: the [`local.git_hooks`](../../../../../dcg/README.md#custom-packs) pack of dcg blocks these commands.
