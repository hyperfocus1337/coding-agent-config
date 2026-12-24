# Supported hooks

The 4 advisory hooks and `block-destructive-commands` have a toggle. An advisory hook formats, lints, or type-checks. The 5 supported hooks are in `HOOKS` in [`core.ts`](../../core.ts):

- `format-code`
- `lint-code` and `lint-prose`
- `type-check-code`
- `block-destructive-commands`

Turning off `block-destructive-commands` skips all dcg checks, including the pack that blocks agent writes to hook toggle keys, and the pack that blocks `git commit --no-verify`. An agent can then skip the git guards `block-secret-commits` and `block-commit-attribution`. This also happens with `all`. Prefer `dcg allow-once <code>` when you only need to approve one command.

`PARTS` in [`core.ts`](../../core.ts) lists the tools that have their own toggle: `oxfmt`, `org-tables`, `terraform`, `shfmt`, `ruff`, and `gofmt` of `format-code`, `ruff`, `oxlint`, `shellcheck`, `yamllint`, `ansible-lint`, `tflint`, `rumdl`, `awk`, `doc-refs`, and `typos` of `lint-code`, and `tsc`, `pyrefly`, and `go-vet` of `type-check-code`.

The other guards (`enforce-cli-tools`, `block-commit-attribution`, `block-secret-commits`) keep their own escape hatches and have no toggle. `track-session-changes` only writes a log.

`format-staged-files`, the git `pre-commit` hook, removes the variable before it runs the formatters, so a commit is formatted also while a formatter is off for the session. The repository setting applies to that hook too: a formatter that is off for the repository does not format the commit.
