# hooks

Hooks run on agent events, for example after each `Write` or `Edit`, before a `Bash` call, or when the agent stops. Each hook is one folder here, with its TypeScript code and its own README. `toggle-hook` is the exception: it runs only when you type `/toggle-hook`, not on an agent event, and turns the advisory hooks and `block-destructive-commands` off or on. It is here and not in [`mods/`](../mods/README.md) because its `HOOKS` list names those hooks, and it has a pi and omp adapter.

Each hook has one TypeScript core with an adapter for each agent: a Claude Code mod, a pi and omp extension, and a Codex command hook. `lint-code` and `type-check-code` run as command hooks in Claude Code, not as mods. Three more hooks are git hooks, not agent hooks, see [Git hooks](#git-hooks). A mod needs Claude Code 2.1.296 or later, the oldest version tested. [`docs/hooks/`](../../docs/hooks/README.md) gives the design, the rules to write a hook, the API facts of each agent, and the decisions.

`just hooks-check` type-checks the moved hooks and their tests, validates each mod with `claude plugin validate`, and runs the `test/check.ts` of each hook that has one. It reads the Claude Code types that the engine writes into `~/.claude/hooks/<hook>/.claude-plugin/types/`, so run it after `just chezmoi` and one interactive Claude Code session. A `claude -p` run does not write them. The Node types come from the `@types/node` of [`scripts/check/hooks/package.json`](../../scripts/check/hooks/package.json). The check runs `pnpm install --frozen-lockfile` when `node_modules` is missing or older than `pnpm-lock.yaml`.

`just check-changed` runs lint-code, Vale, and `oxfmt --check` over the changed and untracked files of this repository.

In a Claude Code session in this repository, a Stop hook in [`.claude/settings.json`](../../.claude/settings.json) runs [`check-changed-hooks.sh`](../../scripts/check/hooks/check-changed-hooks.sh). It runs the `test/check.ts` of each hook folder with uncommitted code changes, and of each hook whose test imports such a folder. After a pass, it runs them again only when the code changes. A failure goes to the agent once. [`test/check-changed-hooks.sh`](../../scripts/check/hooks/test/check-changed-hooks.sh) is its self-check.

## Agent hooks

The hooks are in groups by the agent event that starts them. The Event column gives the name of that event in each agent, and the tools that the hook takes.

### Before a tool call

A hook in this group can block the call.

| Hook                                                                 | Event                                                                                                                   | Summary                                                                                                                                                                                                                                                                        |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`enforce-cli-tools`](enforce-cli-tools/README.md)                   | Mod `tool.call` (Bash, Monitor); pi `tool_call`; Codex `PreToolUse` (Bash)                                              | Blocks a banned CLI tool in command position and names the replacement. Table-driven. TypeScript, for Claude Code, pi, omp, and Codex.                                                                                                                                         |
| [`block-destructive-commands`](block-destructive-commands/README.md) | `PreToolUse` (Bash, PowerShell, Monitor) in Claude Code; Codex `PreToolUse` (Bash); pi `tool_call`; Freehand `pre_bash` | Blocks a shell command that the [dcg](https://github.com/Dicklesworthstone/destructive_command_guard) binary denies, such as `git reset --hard` or `rm -rf`. mise installs dcg. Claude Code and Codex run `guard.sh`, pi and omp run `pi.ts`, and Freehand runs `freehand.ts`. |

### After a tool call

| Hook                                   | Event                                                                                                                                                                                                        | Summary                                                                                                                                                                                                                                                                                                                                            |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`format-code`](format-code/README.md) | Mod `tool.call` (Write, Edit, Bash), `turn.complete`, `session.start`, `session.end`; Claude Code `PostToolUse` and `PostToolUseFailure` (REPL); pi `tool_result`; Codex `PostToolUse` (Bash, `apply_patch`) | Formats edited files by extension: oxfmt for JavaScript, TypeScript, JSON, CSS, HTML, YAML, TOML, and Markdown, Emacs for Org tables, `terraform fmt`, `shfmt`, `ruff format`, and `gofmt`; on Bash, the files the command just wrote, Markdown only for oxfmt. Needs the formatter of each file. TypeScript, for Claude Code, pi, omp, and Codex. |
| [`lint-prose`](lint-prose/README.md)   | Mod `tool.call` (Write, Edit, Bash); pi `tool_call` and `tool_result`; Codex `PostToolUse` (`apply_patch`, Bash)                                                                                             | Lints the prose in edited Markdown, Org, HTML, and text files with Vale. Only the paragraphs git reports as changed count. TypeScript, for Claude Code, pi, omp, and Codex.                                                                                                                                                                        |

### Before and after a tool call

| Hook                                                       | Event                                                                                                                                                                                                                                                                                                                                                                      | Summary                                                                                                                                                                                                                                                                              |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`track-session-changes`](track-session-changes/README.md) | Mod `tool.call` (Bash, Write, Edit, NotebookEdit), `session.start`, `turn.complete`, `session.end`, and `command.run` (`/session-changes`); `PostToolUse` and `PostToolUseFailure` (REPL) in Claude Code; pi `tool_call`, `tool_result`, `tool_execution_end`, `session_start`, `registerCommand`; Codex `PreToolUse`, `PostToolUse` (Bash, `apply_patch`), `SessionStart` | Logs each file a session changes, with the tool, the call window, the first changed line, and the git blobs before and after the call. `/session-changes` lists the changed repositories, folders, and files, and shows their diff. TypeScript, for Claude Code, pi, omp, and Codex. |

### When the agent stops

| Hook                                           | Event                                                                                             | Summary                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`lint-code`](lint-code/README.md)             | `Stop` in Claude Code and Codex; Pi `agent_before_settle` and `agent_settled`; omp `session_stop` | Lints changed supported files once before stopping, with Ruff, oxlint, shellcheck, yamllint or ansible-lint, tflint, rumdl, and an awk check of Org tables. Reports paths to documents that were deleted or moved. Gives one automatic correction opportunity. Checks the spelling of changed lines with typos, and the model fixes or accepts each word. |
| [`type-check-code`](type-check-code/README.md) | `Stop` in Claude Code and Codex; Pi `agent_before_settle`; omp `session_stop`                     | Runs `tsc --noEmit` on each project with a changed file, `go vet ./...` on each Go module with one, and `pyrefly check` on the repository once per turn, in parallel: each one when git reports a changed file of its language. TypeScript, for Claude Code, pi, omp, and Codex.                                                                          |

### On a slash command

| Hook                                   | Event                                                    | Summary                                                                                                                                                                                                                                        |
| -------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`toggle-hook`](toggle-hook/README.md) | Mod `command.run` (`/toggle-hook`); pi `registerCommand` | Turns a supported hook off or on until you quit, through `AGENT_HOOKS_DISABLE`, or with `--repo` or `--global` in git config. Codex has no command: set the variable at launch, or run `git config`. TypeScript, for Claude Code, pi, and omp. |

## Git hooks

These hooks are in [`dot_config/git/hooks/`](../../dot_config/git/hooks/). git runs them on each commit, for each agent.

| Hook                                                                                        | Event                                                             | Summary                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`format-staged-files`](../../dot_config/git/hooks/format-staged-files/README.md)           | git `pre-commit` and `post-commit`, set in `~/.config/git/config` | Formats the staged files through the `command.ts` of `format-code` and stages the result, so a write and commit in one Bash call commits formatted text. In `dot_config/git/hooks/`, for each agent.                                                   |
| [`block-secret-commits`](../../dot_config/git/hooks/block-secret-commits/README.md)         | git `pre-commit`, set in `~/.config/git/config`                   | Blocks a commit that would add a secret: a betterleaks scan of the staged diff, plus a rescan of new binary files. In `dot_config/git/hooks/`, for every `git commit`, yours too, but not for `git merge`, `cherry-pick`, `revert`, `rebase`, or `am`. |
| [`block-commit-attribution`](../../dot_config/git/hooks/block-commit-attribution/README.md) | git `commit-msg`, set in `~/.config/git/config`                   | Blocks a commit whose message has a `Co-Authored-By:` trailer. In `dot_config/git/hooks/`, for agent sessions of Claude Code, pi, omp, and Codex.                                                                                                      |

## Shared conventions

### Calls and files

**A failed tool call still changed the disk.** `PostToolUse` fires only after a tool call succeeds; a shell command that exits non-zero raises `PostToolUseFailure`. A command that writes a file and then fails a check has still written the file, so a hook that acts on Bash must run on both.

A mod on `tool.call` and a pi `tool_result` handler see every result, and so does Codex `PostToolUse`. A command hook in Claude Code needs entries on both events. A hook that reports through `hookSpecificOutput` must echo `.hook_event_name` back rather than hardcode it, because `hookEventName` is the discriminant of a per-event schema.

**A path a command names is not always a path it wrote.** Some formatters extract paths from Bash commands and use modification times to select recent files. Code linting does not parse shell commands: it selects changed files from git at stop time. `lint-prose` runs on Bash, but it takes the changed files from the snapshot log of `track-session-changes`, not from the command text or an mtime.

**Formatting on edits, code checks at stop time.** Formatters act on tool results. Code lint and type checks wait until the agent is about to stop, then give one correction opportunity. `Stop` carries no file path, so these hooks ask git what changed and use `stop_hook_active` as a loop guard. Pi uses `agent_before_settle` to collect findings for one correction run, with guards reset at `agent_settled`.

### Failures and missing tools

**Fail open or fail closed, on purpose.** The advisory formatting hooks swallow failures and exit 0, so a hiccup never blocks a tool call. The command hook of `lint-prose` exits 2 to give its findings to the model. The git guards exit 1, which stops the commit and puts the block message in the output of `git commit`. `block-destructive-commands` fails closed: a missing or failed dcg blocks the command.

**A stop is blocked with JSON, not with exit code 2.** `lint-code` and `type-check-code` print `decision: "block"` with the errors as the `reason`, and exit 0. Claude Code takes exit code 2 with `No such file or directory` on stderr for a missing hook script, and lets the stop pass.

**Self-disable when a tool is missing.** A hook checks for its linter, formatter, or scanner and exits 0 when the tool is absent, so a fresh machine is never blocked on an uninstalled dependency.

**Dependencies.** Each command hook needs `node` 23.6 or later, which runs a `.ts` file. pi and omp run `pi.ts` and `omp.ts` in their own runtime. The tools of each hook are in the tables above, and each hook README tells how to install them.

**A missing `node` gives a warning.** A command entry that runs a `.ts` file starts with `command -v node >/dev/null || exit 0`, so a machine with no `node` does not get an error on each call. Then the hook does not run, so a `SessionStart` entry in Claude Code and in Codex checks once for each session that `node` can run a `.ts` file (`process.features.typescript`). If it cannot, the entry prints a `systemMessage`, which both agents show as a warning, with the list of hooks that are off. pi and omp load `pi.ts` and `omp.ts` in their own runtime and need no `node` on `PATH`.

**A missing `node` blocks a commit.** The git guards `block-secret-commits` and `block-commit-attribution` fail closed. With no `node` on the `PATH` of git, their hook command blocks each commit with a message that names the problem.

### Switches and overrides

**One switch for the supported hooks.** `AGENT_HOOKS_DISABLE` lists the hooks that are off, separated by spaces or commas. The formatters, `lint-code`, `lint-prose`, the type checkers, and `block-destructive-commands` read it on each run, and do nothing when it names them. [`/toggle-hook`](toggle-hook/README.md) changes it in the running agent. In Codex, set it at launch.

The other guards do not read the variable, and `format-staged-files` removes it before it runs the formatters. Turning off `block-destructive-commands`, including through `all`, skips all dcg checks. This includes the `--no-verify` block, so an agent can then skip the git guards.

**One switch for each repository.** The same hooks also do nothing when the git config of the repository of a file sets `agent-hook.<hook>.enabled` to `false`. `format-code` also reads `agent-hook.format-code.oxfmt`, `agent-hook.format-code.org-tables`, `agent-hook.format-code.terraform`, `agent-hook.format-code.shfmt`, `agent-hook.format-code.ruff`, and `agent-hook.format-code.gofmt`, `lint-code` reads `agent-hook.lint-code.<tool>` for each of its tools, and `type-check-code` reads `agent-hook.type-check-code.tsc`, `agent-hook.type-check-code.pyrefly`, and `agent-hook.type-check-code.go-vet`. `/toggle-hook --repo <hook>` writes the key, and the key applies across sessions and in `format-staged-files`. The dcg pack `local.agent_hook` blocks an agent command that writes the key.

**Per-repo escape hatches.** `block-secret-commits` reads `.agent-allow-secrets` and `.betterleaksignore`; `enforce-cli-tools` reads `.agent-allow-cli-tools`. Both also accept an environment variable for a one-off override. See the hook README for the exact names. Keep an `.agent-allow-*` file out of git with `.git/info/exclude`, not `.gitignore`.

### Tests and shortcuts

**A test that commits turns off `format-staged-files`.** In an agent session, an agent variable such as `CLAUDECODE=1` is set, so `git commit` in a fixture repository under `$HOME` starts the global pre-commit hook. The hook formats the fixture before the commit, so the commit does not hold the text that the test wrote. Put these lines in each test that commits, before the first commit. They turn off only this hook and keep the other global settings:

```sh
export GIT_CONFIG_COUNT=1
export GIT_CONFIG_KEY_0=hook.format-staged-files.enabled GIT_CONFIG_VALUE_0=false
```

A fixture under `/tmp` or `$TMPDIR` does not need them, because the formatters skip those directories.

**Deliberate shortcuts** carry a `shortcut:` comment naming the ceiling and the upgrade path, matching the marker `rules/code.md` defines.
