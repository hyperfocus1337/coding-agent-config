# Settings

## Turn the hook off

The hook does not read `AGENT_HOOKS_DISABLE`. To let one file through, use an [override](overrides.md). To turn the hook off:

- **One repository:** run `git config hook.block-secret-commits.enabled false` in the repository.
- **One commit of your own:** run `git commit --no-verify` in your own terminal. This also skips the other `pre-commit` and `commit-msg` hooks. dcg blocks this flag in an agent.

## The name rules

The names are in the `secret-filename` rule in [`conf/betterleaks.toml`](../../conf/betterleaks.toml). Edit the `path` pattern there to change what counts as a secret.

Read [Rule dialect](../internals/implementation.md#rule-dialect) before you edit the pattern. Patterns are Go RE2, which has no lookahead. An incorrect pattern turns off the scan with no sign, so run `node test/check.ts` after each edit. [Name ruleset provenance](../internals/research.md#name-ruleset-provenance) records where the list came from and which upstream lists were rejected.

## Per-repo configs

The hook passes `--config` only when `betterleaks config path` answers `default`, which means that no `--config` or environment variable selected a config. betterleaks 1.10 loads a repo config by itself only with `--unsafe-auto-load-config`, so the hook passes the `.betterleaks.toml` or `.gitleaks.toml` of the repo root, in that order, and both scans use it. A config in a cloned repo therefore applies to your own commits in that repo. Such a repo keeps the content rules and loses the name rules. Its config can extend this file to get them back:

```toml
[extend]
path = "/home/example/.config/git/hooks/block-secret-commits/conf/betterleaks.toml"
```

Write your home directory in full. betterleaks 1.10.1 expands neither `~` nor `$HOME` in this path. When it cannot open the file, the betterleaks scan stops and allows each commit with no sign.

The shipped config sets `[extend] useDefault = true`, so the upstream rules and their allowlist still apply. For example, the AWS example key `AKIAIOSFODNN7EXAMPLE` does not block a commit.
