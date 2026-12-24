# lint-code implementation

## File selection

Git returns NUL-separated paths, preserving spaces, newlines, and non-ASCII names. The changed-file check combines the diff against HEAD with untracked files. Before HEAD exists, it uses tracked and untracked files, so staged initial files are included. The explicit full check uses tracked and untracked files regardless of HEAD.

Both checks leave out untracked files in a `node_modules` folder, also when no `.gitignore` names it. In a new repository without a `.gitignore`, the check of each installed file reached the 60-second hook timeout, and the stop got no report. A tracked file in `node_modules` is still checked.

A set removes duplicate paths. Each selected file must be a regular file. A linter then takes the files with its extension or shebang, and the spelling check takes all of them. Stop hooks exclude temporary directories, including macOS `/private/tmp` and `$TMPDIR`; the explicit full check permits them. Selection failures produce coverage notices in stop hooks and fail the explicit command.

The diff includes pre-existing uncommitted work. A `shortcut:` comment names that limit and the upgrade to transcript-based tracking.

## YAML configuration and exclusions

Configuration discovery walks from the target file's directory to the Git root, nearest first. The selected configuration is passed with `-c`; YAML tools run from its directory with a relative filename. Without a project config, tools use their bundled fallback and run from the repository root. This avoids differences between path-based exclusions in nested and root-level checks.

The standalone fallback enables correctness rules only and uses `--strict` to make warnings actionable. ansible-lint gets the yamllint config with `--yamllint-file`, which comes first in its own search, and merges it over its embedded policy. Helm chart templates are excluded only when the corresponding chart has a `Chart.yaml`.

Ansible detection uses directory names or content markers, not generic entry-point names. The module marker accepts `ansible.builtin.copy:` and other builtin module names. It remains a heuristic; no YAML parser or schema dependency is added.

## Correction and final verification

Pi checks once at `agent_before_settle`. Errors request one continuation; notices alone do not. The handler preserves entries and continuation decisions from earlier handlers. `agent_settled` then runs report-only verification and resets state; `sendMessage` displays the report without triggering a new turn.

In Claude Code and Codex, `command.ts` prints a block decision for initial lint findings. On `stop_hook_active`, it reruns the checks and puts remaining findings in `systemMessage`. Omp similarly returns `continue: false` for report-only verification, but omp 19.6.1 drops a `session_stop` result without `continue: true`, so nobody sees that report or a notice without errors. No final report requests another correction. Other stop hooks can cause additional guarded stop events, each of which remains report-only.

## Why a JSON block and not exit code 2

`command.ts` blocks with `{"decision":"block","reason":"<errors>"}` on stdout and exit code 0. Before, it wrote the errors to stderr and exited 2.

Claude Code takes exit code 2 for a hook script that does not exist when stderr holds `No such file or directory`. It then records `Hook script appears to be missing` and lets the stop pass. ShellCheck prints the source line of a finding, so a script that holds this text is enough. A live test on 2026-12-24 showed this in 2.1.358, and `type-check-code` has [the same fix](../../../type-check-code/docs/internals/implementation.md#why-a-json-block-and-not-exit-code-2), with the check for Codex.

## Process and coverage failures

Processes have a 30-second timeout. At the limit, `io.ts` closes the pipes and does not wait for a child of a wrapper script that holds them open. A missing executable returns no result, also when `spawn` throws, such as for a link that points to itself.

A file that a linter module cannot read gives a notice, and the check goes on with the next file. A timeout or signal returns a negative status, which the core treats as unavailable coverage, not as lint findings. Missing tflint plugins and mise version configuration also produce notices. Notices are deduplicated by tool and reason within each check.

typos exits with 2 for a finding, which gives the correction request. Each other nonzero status of typos is unavailable coverage.

Stop hooks fail open with visible notices. The explicit full check collects those same notices as failures. Adapter exceptions are reported without requesting correction; the explicit command exits nonzero. Command-hook configuration has a separate overall timeout, which can still terminate a large check before it reports.

Tflint runs in the module directory because its filter does not work with the previous `--chdir` approach. A module-local configuration wins over the bundled fallback. Ruff and oxlint retain their own configuration discovery.
