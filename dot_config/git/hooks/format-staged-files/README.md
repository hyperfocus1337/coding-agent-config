# format-staged-files

A git `pre-commit` hook that formats the staged files before a commit made in an agent session, so the commit holds the formatted text. The agent formatter hooks run only after a tool call ends, which is too late when one Bash command writes a file and commits it.

It is a git hook, not an agent hook: it has no adapters, and it never stops a commit.

## What it checks

Git starts the hook on each `git commit`, in each repository. The hook formats only when the commit runs in an agent session. Each agent sets a variable in the processes that it starts, and the hook runs when one of these is set:

| Agent       | Variable                     |
| ----------- | ---------------------------- |
| Claude Code | `CLAUDECODE=1`               |
| pi          | `PI_CODING_AGENT=true`       |
| omp         | `OMPCODE=1`                  |
| Codex       | `CODEX_THREAD_ID`, any value |

The hook takes the staged files that the commit adds, copies, modifies, or renames. It gives all of these files to the formatters of [`format-code`](../../../../dot_claude/hooks/format-code/README.md). The formatting rules stay in that hook: the extensions, the oxfmt config, `.prettierignore`, and the skip of `/tmp` and `$TMPDIR`.

The hook skips these files, and the commit takes them as staged:

- A symlink, a submodule, or another path that is not a regular file.
- A file that has unstaged changes, see [Partly staged files](docs/internals/implementation.md#partly-staged-files).

The hook runs no linters. [Limits](docs/internals/implementation.md#limits) gives the reason.

## Requirements

- **git** with config-based hooks: `hook.<name>.command` and `hook.<name>.event`. These need a recent git. An older git ignores the `hook.*` entries and shows no error.
- **Node 23.6 or later** on `PATH`, which runs a `.ts` file.
- **`format-code`** in `~/.claude/hooks/`, and its tools: `oxfmt`, `emacs`, `terraform`, `shfmt`, `ruff`, and `gofmt`. Its README tells how to install them.

## What the model sees

The model sees the output of `git commit` in the Bash result. For each file that the hook changed, the output holds this line:

```text
format-staged-files: reformatted and restaged <path>
```

Git passes this line through, also with `git commit -q`, so the model learns that the commit changed the file. The hook drops the output of the formatters. The hook command always exits 0, so the commit continues.

## What you see

You see the same line in the Bash output of the transcript. A commit that you make yourself, outside an agent, shows no output from this hook.

## Turn it off

Run this command in a repository to turn the hook off there:

```sh
git config hook.format-staged-files.enabled false
```

`AGENT_HOOKS_DISABLE` does not turn this hook off. [Settings](docs/usage/settings.md) gives the other scopes and the effect of `/toggle-hook`. A failure never stops a commit, see [Failure behavior](docs/usage/failures.md).

## Docs

[`docs/README.md`](docs/README.md) lists all pages: usage, and the technical pages for a person or an agent that changes the hook. Run the tests with `node test/check.ts`, see [testing](docs/internals/testing.md).
