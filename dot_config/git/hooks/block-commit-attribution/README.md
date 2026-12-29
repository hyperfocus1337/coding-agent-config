# block-commit-attribution

A git `commit-msg` and `pre-push` hook that blocks a commit made in an agent session when its message has a `Co-Authored-By:` trailer, for any co-author, or when its author or committer is an agent. The model then corrects the commit and runs it again, because you do not want attribution to an agent in commits.

It is a git hook, not an agent hook: it has no adapters, and it covers Claude Code, pi, omp, and Codex with one script, [`main.ts`](main.ts).

## What it checks

The hook checks the message of each `git commit`, and of each `git merge` that makes a merge commit, in an agent session. It blocks the commit when a line starts with `co-authored-by:`, in upper or lower case and for any name, also the name of a person. It also blocks the commit when the email address of the author or the committer is at `anthropic.com` or `openai.com`. A commit that you make yourself in your own terminal does not get this check. [What it checks](docs/usage/checks.md) gives the exact rule and what passes.

At each `git push` in an agent session, the hook checks the commits that no remote has. It blocks the push when one of them has such an address as author, committer, or co-author. So it also catches a commit of `git cherry-pick`, a plain `git rebase`, or `git commit-tree`.

## Requirements

- **git** with config-based hooks: `hook.<name>.command` and `hook.<name>.event`. An older git ignores the `hook.*` entries and shows no error. Ubuntu 24.04 has such an old git, so the [cloud bootstrap](../../../../templates/bootstrap/docs/implementation.md#a-git-that-runs-the-hooks) pins a newer one.
- **Node 23.6 or later** on the `PATH` of git, which runs a `.ts` file. Without it, each commit blocks, see [Failure behavior](docs/usage/failures.md).

## What the model sees

The model sees the output of `git commit` in the Bash result. When the hook blocks, the commit does not occur and the output holds this line, or a line that names the agent author or committer:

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
