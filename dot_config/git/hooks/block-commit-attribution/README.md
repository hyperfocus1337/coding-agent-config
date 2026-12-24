# block-commit-attribution

A git `commit-msg` hook that blocks a commit made in an agent session when its message has a `Co-Authored-By:` trailer, for any co-author. The model then removes the trailer and runs the commit again, because you do not want attribution lines in commits.

It is a git hook, not an agent hook: it has no adapters, and it covers Claude Code, pi, omp, and Codex with one script, [`main.ts`](main.ts).

## What it checks

The hook checks the message of each `git commit`, and of each `git merge` that makes a merge commit, in an agent session. It blocks the commit when a line starts with `co-authored-by:`, in upper or lower case and for any name, also the name of a person. A commit that you make yourself in your own terminal does not get this check. [What it checks](docs/usage/checks.md) gives the exact rule and what passes.

## Requirements

- **git** with config-based hooks: `hook.<name>.command` and `hook.<name>.event`. An older git ignores the `hook.*` entries and shows no error.
- **Node 23.6 or later** on the `PATH` of git, which runs a `.ts` file. Without it, each commit blocks, see [Failure behavior](docs/usage/failures.md).

## What the model sees

The model sees the output of `git commit` in the Bash result. When the hook blocks, the commit does not occur and the output holds this line:

```text
Blocked: remove the Co-Authored-By trailer from the commit message and run the commit again. The user does not want attribution lines in commits.
```

A commit that passes gives no output from this hook.

## Turn it off

| Scope          | How                                                                            |
| -------------- | ------------------------------------------------------------------------------ |
| One commit     | Run the commit in your own terminal, outside an agent                          |
| One repository | Run `git config hook.block-commit-attribution.enabled false` in the repository |

An agent cannot do this itself, see [Settings](docs/usage/settings.md).

## Docs

[`docs/README.md`](docs/README.md) lists all pages: usage, and the technical pages for a person or an agent that changes the hook. Run the tests with `node test/check.ts`, see [testing](docs/internals/testing.md).
