# format-code

Formats the files that a Write, an Edit, or a Bash call changed, with the formatter for the extension of each file. It runs after each tool call, so the model reads back formatted files, and Markdown and Org tables stay aligned while the model edits them. It works in Claude Code, pi, omp, and Codex.

| Extensions                                                  | Formatter                                                                           | Command                                         | Key          |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------- | ------------ |
| `.md` `.ts` `.json` `.css` `.html` `.yaml` `.toml` and more | [oxfmt](docs/formatters/oxfmt.md), all files in one run                             | `oxfmt <files>`                                 | `oxfmt`      |
| `.org`                                                      | [Org table alignment](docs/formatters/org-tables.md) in Emacs, all files in one run | `emacs --batch --no-init-file --eval <el>`      | `org-tables` |
| `.tf` `.tfvars` `.tftest.hcl`                               | [terraform fmt](https://developer.hashicorp.com/terraform/cli/commands/fmt)         | `terraform fmt -no-color <file>`                | `terraform`  |
| `.tofu` `.tofutest.hcl`                                     | [tofu fmt](https://opentofu.org/docs/cli/commands/fmt/)                             | `tofu fmt -no-color <file>`                     | `terraform`  |
| `.sh` `.bash`                                               | [shfmt](docs/formatters/shfmt.md)                                                   | `shfmt -l -w [-i 2 -ci] <file>`                 | `shfmt`      |
| `.py` `.pyi`                                                | [ruff format](docs/formatters/ruff.md)                                              | `ruff format --no-cache --force-exclude <file>` | `ruff`       |
| `.go`                                                       | [gofmt](https://pkg.go.dev/cmd/gofmt)                                               | `gofmt -w <file>`                               | `gofmt`      |

A Bash call formats only the files that changed during the call, and gives oxfmt only Markdown. The hook skips temporary folders. [Files](docs/usage/files.md) gives the full rules.

The git pre-commit hook [`format-staged-files`](../../../dot_config/git/hooks/format-staged-files/README.md) runs the same formatters on the staged files of a commit.

## Requirements

- **oxfmt** on `PATH`, for the oxfmt extensions: the npm package at a pinned version, see [`docs/formatters/oxfmt.md`](docs/formatters/oxfmt.md#requirements).
- **Emacs** on `PATH`, for `.org`. Tested with GNU Emacs 30.1, 30.2, and 31.1.
- **terraform** on `PATH`, for `.tf`, `.tfvars`, and `.tftest.hcl`. Tested with Terraform 1.16.5, 1.16.6, and 1.17.3.
- **tofu** on `PATH`, for `.tofu` and `.tofutest.hcl`. Tested with OpenTofu 1.13.11.
- **shfmt** on `PATH`, for `.sh` and `.bash`. Tested with shfmt 3.14.1 and 3.15.0.
- **ruff** on `PATH`, for `.py` and `.pyi`. Tested with ruff 0.17.0 and 0.17.7. [`lint-code`](../lint-code/README.md#requirements) tells how to install it.
- **gofmt** on `PATH`, for `.go`. It is part of Go. Tested with Go 1.27.5.

Without a formatter, the hook leaves its files as they are. The hook never installs a formatter from the network.

- **git**, for the Bash sweep, the repository keys, and the amend hint.
- **Node 23.6 or later** for `command.ts`, which Codex and `format-staged-files` run. The mod, `pi.ts`, and `omp.ts` run in the process of the agent and need no `node` of their own.

```sh
brew install emacs hashicorp/tap/terraform opentofu shfmt ruff go
```

```sh
pnpm add -g oxfmt@0.83.0
```

## What you see

The hook formats the file in place and shows no message. When a formatter is missing or fails, the file stays as it is, and the call is not blocked. See [Failure behavior](docs/usage/failures.md).

The model gets a message in one case: a Bash command commits a file, and the hook then formats that file. See [Amend hint](docs/usage/amend-hint.md).

## Turn it off

| Scope          | The hook                          | One formatter, by its key               |
| -------------- | --------------------------------- | --------------------------------------- |
| Session        | `/toggle-hook format-code`        | `/toggle-hook format-code.oxfmt`        |
| One repository | `/toggle-hook --repo format-code` | `/toggle-hook --repo format-code.oxfmt` |

Codex has no `/toggle-hook` command. [Settings](docs/usage/settings.md) gives the environment variable and the Git config keys to use there.

## Docs

[`docs/README.md`](docs/README.md) lists all pages: usage, one page for each formatter, and the technical pages for a person or an agent that changes the hook. Run the tests with `node test/check.ts`, see [testing](docs/internals/testing.md).
