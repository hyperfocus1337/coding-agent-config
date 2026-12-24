# lint-code tests

Run `node test/check.ts` from `dot_claude/hooks/lint-code`, or `just hooks-check` from the repository. Tests need Node 23.6 or later, git, and sh. They use stand-in linters and need no installed Ruff, tsc, Pyrefly, shellcheck, tflint, rumdl, or typos. The Org table cases run the awk of the system.

Fixtures live under `$HOME` because lint-code skips scratch directories. Fixture commits disable git hooks for that command only. A `finally` block removes the fixtures. The test clears `AGENT_HOOKS_DISABLE` so it can check a hook disabled in the parent session.

`test/check.ts` imports the unit tests for each linter module that has its own logic: `test/yaml.ts`, `test/tflint.ts`, `test/org-tables.ts`, `test/doc-refs.ts`, and `test/typos.ts`. They call the `command` of the module with the stub `Io` of `test/stub.ts` and run first.

`test/doc-refs.ts` uses a real git repository in the temporary folder, and checks headings only with rumdl installed. `test/org-tables.ts` also runs that command on a damaged table and on the rows that the check leaves. The routing case in `check.ts` covers the one-line commands of ruff, oxlint, shellcheck, rumdl, and awk. The case after it covers the shebang route and the chezmoi templates of shellcheck, and the next one covers the shells that shellcheck does not support.

## Spelling

`test/typos.ts` checks that typos gets the paths on stdin, without a name that has a newline, that a finding gives the request, and that only findings on changed lines count. With typos installed, it also runs the real typos with the shared word list and with a `.typos.toml` that excludes a file and accepts a word.

`test/check.ts` covers the entry points. For a finding, the first stop returns a block decision with the request as the reason, and the next stop returns the finding in `systemMessage`. With real git, a finding on a changed line counts and one on an unchanged line does not. The `spell` key, the session tool name, and the repo key turn the check off. The explicit full check fails on a finding.

## Coverage

- YAML configuration discovery checks each supported filename, nearest-first selection, and the repository boundary. Ansible configuration, builtin module detection, generic basenames, and Helm exclusions are covered.
- The fallback policy limits lines to 100 characters, allows a key with one long word such as a URL, and leaves other formatting to oxfmt. ansible-lint gets the nearest project `.yamllint`, else the bundled one, with `--yamllint-file`. With oxfmt installed, a contract check formats a plain YAML file and a playbook with oxfmt and requires no findings from yamllint and ansible-lint, with a user yamllint config that extends the default rules and a project `.ansible-lint` with no `skip_list`. Missing tools and timeouts emit one coverage notice per tool and reason; a full check treats unavailable coverage as failure.
- Terraform module configuration and per-linter disable keys remain covered.
- The repo key of a tool skips that tool in the stop hook and in the full check, and a value that is not a boolean keeps it on. With `ansible-lint` off, Ansible YAML goes to yamllint.
- Temporary paths are skipped, including macOS `/private/tmp` and custom `$TMPDIR` paths.
- Real git selection includes staged, unstaged, untracked, old-mtime, space-containing, newline-containing, and non-ASCII filenames. Deleted files, ignored files, and untracked files in `node_modules` are excluded, and a staged file in `node_modules` is included.
- A clean repository starts no linter. A nested session directory still runs linters at the root. Outside git, nothing runs. Before the first commit, staged and untracked files count. The explicit full-repository command includes clean tracked files.
- With `--changed`, the explicit command leaves out clean tracked files and finds the errors that the stop hook reports. The correction message names that command.
- Stop payloads return a block decision with initial findings and exit 0, also when a finding holds `No such file or directory`. A coverage notice goes with the errors in the reason. Guarded stops rerun checks and report remaining errors through `systemMessage`. Disabled hooks, disabled linters, and repository disable keys still skip automatic checks.
- Pi registers only `agent_before_settle` and `agent_settled`, not per-tool events. The lint and type-check handlers compose their findings into one boundary result. The correction boundary does not repeat checks, including a check that passed initially. Settlement runs final verification without requesting continuation, then resets the guards.
- Pi and omp skip aborted and failed runs. Omp registers only `session_stop` and uses `stop_hook_active` for report-only final verification.

## Failures and settings

- A process stops at its time limit, also when a child of a wrapper script keeps the pipes open. A program that `spawn` refuses to start counts as missing.
- A file or document that cannot be read gives a notice, and the other findings stay. A source line with the text of the mise shim error does not hide a finding.
- With oxlint installed, a file that the project configuration ignores gives no finding. The Org case also reads a Latin-1 file. `grep.column` and `submodule.recurse` in the git configuration do not change the document path check.

`type-check-code` also has its own adapter and command tests. `just hooks-check` type-checks the adapters against the installed Pi declarations.
