# lint-code

Checks changed and untracked source files when the agent is about to stop. Lint errors give the model one automatic correction opportunity. A final verification reports remaining failures without requesting another correction. Spelling findings in the changed lines go with the lint errors, and the model fixes or accepts each word. Formatters still run after edits.

It works in Claude Code, pi, omp, and Codex.

## What it checks

The hook finds the Git repository root and checks supported regular files from the diff against HEAD and the untracked file list. This includes staged and unstaged work, including work from before the session. Before the first commit, staged and untracked files are checked. Deleted files, ignored untracked files, untracked files in `node_modules`, and files under `/tmp`, `/var/tmp`, or `$TMPDIR` are skipped. Outside Git, the stop hook does nothing.

| Extensions                                                   | Linter                                               | Page                                     |
| ------------------------------------------------------------ | ---------------------------------------------------- | ---------------------------------------- |
| `.py`                                                        | `ruff check --quiet --no-cache`                      | [ruff](docs/linters/ruff.md)             |
| `.js`, `.jsx`, `.ts`, `.tsx`, `.mjs`, `.cjs`, `.mts`, `.cts` | `oxlint --deny-warnings`                             | [oxlint](docs/linters/oxlint.md)         |
| `.sh`, `.bash`, or a shell shebang                           | `shellcheck -S warning`                              | [shellcheck](docs/linters/shellcheck.md) |
| `.yml`, `.yaml`                                              | `yamllint --strict` or `ansible-lint -q`             | [YAML](docs/linters/yaml.md)             |
| `.tf`                                                        | `tflint --filter=<file> --format=compact --no-color` | [tflint](docs/linters/tflint.md)         |
| `.md`, `.markdown`                                           | `rumdl check --enable <17 rules>`                    | [rumdl](docs/linters/markdown.md)        |
| `.org`                                                       | `awk` with the program of `linters/org-tables.ts`    | [Org tables](docs/linters/org-tables.md) |

A `.sh` or `.bash` script whose shebang names a shell that shellcheck does not support, such as zsh or fish, is not checked. In a chezmoi source, shellcheck also takes shell templates (`.tmpl`). Other templates are not checked.

`.tfvars` and prose get no linter. [`lint-prose`](../lint-prose/README.md) remains separate.

### Document paths

The hook also looks for paths such as `docs/setup.md#install` in the text of every file. It reports a path to a document that was deleted or moved, and a heading that the document does not have. See [Document paths](docs/linters/doc-refs.md).

### Spelling

typos reads every selected file, also a file that has no linter in the table. The hook sends the findings on changed lines to the model, which fixes a mistake or accepts a correct word. See [Spelling](docs/linters/typos.md) for where an accepted word goes.

## What you see

The model gets the lint errors and the spelling findings one time, and fixes them. At the next stop, you get a report of the failures that remain, but not in omp. See [Correction and verification](docs/usage/correction.md). A missing linter gives a notice and does not block. A check that takes too long is stopped, see [Failure behavior](docs/usage/failures.md).

## Check a whole repository

```sh
node ~/.claude/hooks/lint-code/repository.ts /path/to/repository
```

The command changes no files and can run in CI. With `--changed`, it checks only the changed files. See [Repository check](docs/usage/repository-check.md).

## Requirements

Install the linters needed for the languages you check. Missing linters produce coverage notices in stop hooks and fail the full-repository command. Git is required; command adapters need Node 23.6 or later.

```sh
uv tool install ruff
uv tool install ansible-lint
pnpm add -g oxlint
mise use -g tflint@0.66.0
mise use -g rumdl@0.3.4
mise use -g typos@1.53.0
```

Install shellcheck and yamllint through the platform package manager. awk is part of macOS and Linux. Initialize bundled tflint plugins on each machine:

```sh
tflint --init --config ~/.claude/hooks/lint-code/config/.tflint.hcl
```

After a Codex hook entry changes, trust it again in the Codex TUI on each machine. See [Codex trust](../../../docs/agents/codex.md#trust).

## Turn it off

| Scope          | The hook                        | One tool                             |
| -------------- | ------------------------------- | ------------------------------------ |
| Session        | `/toggle-hook lint-code`        | `/toggle-hook lint-code.ruff`        |
| One repository | `/toggle-hook --repo lint-code` | `/toggle-hook --repo lint-code.ruff` |

Codex has no `/toggle-hook` command. [Settings](docs/usage/settings.md) gives the environment variables, the Git config keys, and the list of tools.

## Docs

[`docs/README.md`](docs/README.md) lists all pages: usage, one page for each linter, and the technical pages for a person or an agent that changes the hook. Run the tests with `node test/check.ts`, see [testing](docs/internals/testing.md).
