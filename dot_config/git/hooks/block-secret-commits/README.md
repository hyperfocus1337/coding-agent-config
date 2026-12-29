# block-secret-commits

A git `pre-commit` hook that blocks a commit that would add a secret. It is a safety net for an accidental `git add .`, not a replacement for a good `.gitignore`.

It is a git hook, not an agent hook. It runs on every `git commit`: yours, and those of Claude Code, pi, omp, and Codex. Git does not start it for `git merge`, `cherry-pick`, `revert`, `rebase`, or `am`, see [Known gaps](docs/usage/checks.md#known-gaps). [`main.ts`](main.ts) holds both scans and the git entry point. An agent cannot skip it with `git commit --no-verify` or `-n`, or turn it off with a `hook.block-secret-commits.*` git config key: the [`local.git_hooks`](../../../dcg/README.md#custom-packs) pack of dcg blocks these commands.

## What it checks

Git starts the hook on each `git commit`, in each repository, before it writes the commit. The hook runs two checks:

- **betterleaks scan:** scans the staged diff with [betterleaks](https://github.com/betterleaks/betterleaks), a secret scanner. It finds a secret value in an ordinary file, and a file whose name alone marks it as a secret.
- **Binary scan:** scans the content and the names of the newly added binary files, because the betterleaks scan skips binary files.

Both checks see only what the commit would add, so a secret in an untracked file does not block an unrelated commit. A modified binary that git already tracks is not checked. [What it checks](docs/usage/checks.md) gives the file names that block and the known gaps.

## Requirements

- **git** with config-based hooks: `hook.<name>.command` and `hook.<name>.event`. An older git ignores the `hook.*` entries and shows no error.
- **Node 23.6 or later** on the `PATH` of git, which runs `.ts` files without a flag. Without it, each commit blocks, see [Failure behavior](docs/usage/failures.md).
- **betterleaks 2** on `$PATH`. With version 1, the betterleaks scan gives a warning and does nothing, and the binary scan blocks. Without it, the betterleaks scan does nothing and the binary scan blocks each newly added binary. See [Install betterleaks](docs/usage/install.md).

## What you see

When the hook blocks, the commit does not occur. The output of `git commit` names the file and lists the fixes, and it never shows the secret value. A passing commit gives no output, except a warning when the content scan fails or reaches its 4 s cap. See [Messages](docs/usage/messages.md) and [Failure behavior](docs/usage/failures.md).

## When it blocks a file that you want to commit

1. **A real secret:** remove it, or add the file to `.gitignore`.
2. **A false finding in a text file:** put a `betterleaks:allow` comment on the line, or add the fingerprint to `.betterleaksignore`. For a finding on the file name, use `.agent-allow-secrets`.
3. **A binary file:** add its path to `.agent-allow-secrets` in the repository root.

[Overrides](docs/usage/overrides.md) gives the format of each one. To turn the hook off for one repository, run `git config hook.block-secret-commits.enabled false` in it, see [Settings](docs/usage/settings.md).

## Docs

[`docs/README.md`](docs/README.md) lists all pages: usage, and the technical pages for a person or an agent that changes the hook. Run the tests with `node test/check.ts`, see [testing](docs/internals/testing.md).
