# lint-code

Checks changed and untracked source files when the agent is about to stop. Lint errors give the model one automatic correction opportunity. A final verification reports remaining failures without requesting another correction. Spelling findings in the changed lines go with the lint errors, and the model fixes or accepts each word. Formatters still run after edits.

| Agent                 | Adapter                                                                                    | Loaded by                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| Pi                    | `pi.ts`: `agent_before_settle` for correction, `agent_settled` for final verification      | `dot_pi/agent/modify_settings.json`                                              |
| omp                   | `omp.ts`: `session_stop`, report-only when `stop_hook_active` is true                      | `dot_omp/private_agent/private_config.yml`                                       |
| Claude Code and Codex | `command.ts`: `Stop`, exit 2 for correction, exit 0 with `systemMessage` for final reports | `dot_claude/modify_private_settings.json.tmpl` and `dot_codex/modify_hooks.json` |

## What it checks

The hook finds the Git repository root and checks supported regular files from the diff against HEAD and the untracked file list. This includes staged and unstaged work, including work from before the session. Before the first commit, staged and untracked files are checked. Deleted files, ignored untracked files, and files under `/tmp`, `/var/tmp`, or `$TMPDIR` are skipped. Outside Git, the stop hook does nothing.

| Extensions                                                   | Linter                                               |
| ------------------------------------------------------------ | ---------------------------------------------------- |
| `.py`                                                        | `ruff check --quiet --no-cache`                      |
| `.js`, `.jsx`, `.ts`, `.tsx`, `.mjs`, `.cjs`, `.mts`, `.cts` | `oxlint --deny-warnings`                             |
| `.sh`, `.bash`, or a shell shebang                           | `shellcheck -S warning`                              |
| `.yml`, `.yaml`                                              | `yamllint --strict` or `ansible-lint -q`             |
| `.tf`                                                        | `tflint --filter=<file> --format=compact --no-color` |
| `.md`, `.markdown`                                           | `rumdl check --enable <17 rules>`                    |
| `.org`                                                       | `awk` with the program of `linters/org-tables.ts`    |

A file without an extension goes to shellcheck when its first line is a `sh`, `bash`, `dash`, or `ksh` shebang. In a chezmoi source, shellcheck also takes a `.tmpl` file that has the `.sh.tmpl` or `.bash.tmpl` ending or a shell shebang. shellcheck cannot parse template actions, so the hook replaces each `{{ … }}` with a placeholder word on the same line, and shellcheck reads that text. It does not report a missing quote around an action. Templates in other languages, and `.tmpl` files outside a chezmoi source, are not checked.

`.tfvars` and prose get no linter. [`lint-prose`](../lint-prose/README.md) remains separate.

### Document paths

The hook also looks for paths such as `docs/setup.md#install` in the text of every file. It reports a path to a document that was deleted or moved, and a heading that the document does not have. See [Document paths](docs/linters/doc-refs.md).

### Spelling

`typos --format brief --force-exclude` reads every selected file in one run, also a file that has no linter in the table, such as `.toml`, `.json`, or a `Justfile`. The hook sends the findings on changed lines to the model, which fixes a mistake or accepts a correct word. A word that is correct in any repository goes in `config/spelling.toml.tmpl`, and a word of one repository goes in its `.typos.toml`. See [Spelling](docs/linters/typos.md).

Linters with their own configuration or routing have a page in `docs/linters/`, see [Docs](#docs).

## Full-repository check

Run from any target repository:

```sh
node ~/.claude/hooks/lint-code/repository.ts
```

Pass a directory to check another repository:

```sh
node ~/.claude/hooks/lint-code/repository.ts /path/to/repository
```

From this source repository, `just lint-code /path/to/repository` uses the same implementation. The full check includes clean tracked files and untracked files that Git does not ignore. It allows repositories in temporary directories. It does not modify files or request model work, so it can also run in CI.

The exit status is 0 only when selected checks pass. Lint errors, spelling findings, missing tools, timeouts, missing plugins, and selection failures return a nonzero status. The session toggle and the `enabled` repo key do not disable an explicit full check. The repo keys for single tools and `CLAUDE_LINT_DISABLE` still apply, so a repository can leave out a linter that it does not use. Only supported extensions get a linter, not every file or language in the repository.

### Changed files only

With `--changed`, the command checks the same files as the stop hook: the changed and untracked files.

```sh
node ~/.claude/hooks/lint-code/repository.ts --changed
```

The correction message of the stop hook names this command, so the model can check its fix before it stops. The command reads nothing from stdin. `command.ts` needs a payload on stdin, and a command guard can block a pipe into `node`. The session toggle and the `enabled` repo key turn this check off, as they do for the hook. A coverage notice goes to stderr and does not change the exit status.

## Correction and verification

Initial lint errors instruct the model to fix the errors and to run `repository.ts --changed`. Spelling findings instruct it to fix or accept each word. Missing tools, timeouts, and adapter exceptions instead produce coverage notices without requesting correction. Notices for the same unavailable tool and reason are deduplicated within a check.

Pi combines lint and type-check findings at the same boundary. It verifies after all automatic processing ends. Claude Code, Codex, and omp verify when `stop_hook_active` is true. Final failures are reports only, never another automatic correction request.

Other stop hooks can cause additional stop events; the command and omp adapters remain report-only on those events. Aborted Pi activities and aborted or failed omp activities do not start verification.

A clean verification produces no extra message. A report is not a guarantee of complete coverage when tools were unavailable. In Claude Code and Codex, final coverage notices and failures are surfaced with `systemMessage`.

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

## Settings

- **Session:** `/toggle-hook lint-code`, or `AGENT_HOOKS_DISABLE=lint-code` at launch.
- **Repository:** `/toggle-hook --repo lint-code`, or set Git config `agent-hook.lint-code.enabled` to `false`.
- **Tool in a repository:** `/toggle-hook --repo lint-code.<tool>`, or set Git config `agent-hook.lint-code.<tool>` to `false`. The tools are `ruff`, `oxlint`, `shellcheck`, `yamllint`, `ansible-lint`, `tflint`, `rumdl`, `awk`, `doc-refs`, and `typos`. With `ansible-lint` off, Ansible YAML gets the yamllint checks. A value that is not a boolean keeps the tool on.
- **Language:** `CLAUDE_LINT_DISABLE` accepts `py`, `js`, `sh`, `yaml`, `tf`, `md`, `org`, `refs`, `spell`, or `all`, separated by spaces or commas.
- **Removal:** remove the adapter entry from the corresponding agent configuration.

## Failure behavior and tests

Processes have a 30-second timeout. Command-hook configuration also imposes an overall timeout, which can terminate a large changed-file check before it reports. Use the explicit full-repository command for broad checks without that hook-level limit.

Run `node test/check.ts` from this directory, or `just hooks-check` from the repository. Tests use Git and stand-in linters. See [testing](docs/testing.md) and [implementation](docs/implementation.md).

## Docs

### Linters

| Page                                       | Content                                                                         |
| ------------------------------------------ | ------------------------------------------------------------------------------- |
| [YAML](docs/linters/yaml.md)               | yamllint and ansible-lint: configuration discovery, routing, and Helm templates |
| [Terraform](docs/linters/tflint.md)        | tflint: module directory and configuration                                      |
| [Markdown](docs/linters/markdown.md)       | rumdl: the 17 rules it runs and why the other rules stay off                    |
| [Org tables](docs/linters/org-tables.md)   | awk: the 2 kinds of damaged table row it reports, and the rows it leaves        |
| [Document paths](docs/linters/doc-refs.md) | doc-refs: the dead paths and headings it reports, and its limits                |
| [Spelling](docs/linters/typos.md)          | typos: how the model decides on a finding, and where an accepted word goes      |

### Hook

| Page                                     | Content                                                                  |
| ---------------------------------------- | ------------------------------------------------------------------------ |
| [Implementation](docs/implementation.md) | Module boundaries, file selection, correction flow, and process failures |
| [Testing](docs/testing.md)               | How to run the tests and what they cover                                 |
| [Research](docs/research.md)             | Tool choices and timings                                                 |
