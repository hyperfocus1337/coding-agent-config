# Hook decisions

Why the hooks are built as [`README.md`](README.md) and [`authoring.md`](authoring.md) describe. Each entry gives the decision, the reason, and the cost. You took each decision on 2026-10-18 or 2026-10-19, when the hooks moved from bash to TypeScript.

## One core for 4 agents

**Decision:** each hook has one copy of its logic, which Claude Code, pi, omp, and Codex use. **Why:** before the move, pi and omp ran only `track-session-changes`, through a separate extension, and a fix to one copy did not reach the other. **Cost:** each hook has 3 adapters to keep in step with 3 hook APIs.

## A mod where the mod API covers the hook, else a command hook

**Decision:** the Claude Code adapter is a mod when the mod API can do what the hook needs. Else it is `command.ts` as a command hook. **Why:** a mod runs in process and starts no Node, about 18 ms less for each call. **Cost:** the mod API is in early access and can change with no notice.

## No shared library between hooks

**Decision:** each hook folder imports nothing outside it. There is no shared `lib/` folder. **Why:** you can deploy, load, test, or turn off one hook alone. **Cost:** some small I/O functions exist in more than one `io.ts`.

## Adapters read the environment, cores get values

**Decision:** each adapter reads the environment variables of its hook and passes values or an `Io` object to the core. **Why:** a mod must spell each `$` call with a literal name at the call site, so a core that takes `$` does not validate. A core with no I/O is also easy to test with stubs.

## Mods load through `CLAUDE_CODE_PLUGIN_DIRS`

**Decision:** the `env` block of `modify_private_settings.json.tmpl` sets `CLAUDE_CODE_PLUGIN_DIRS` to the list of mod folders. **Why:** it needs no marketplace and no install step. chezmoi deploys the folder, and the next session loads it. Each folder keeps the default `hooks/hooks.json` and `hooks/register.ts`, not a `"hooks"` field in `plugin.json`.

## pi and omp load their files through the `extensions` setting

**Decision:** `extensions` in the settings of pi and omp names `~/.claude/hooks/<hook>/pi.ts`, and in omp also `omp.ts`. **Why:** pi resolves the imports of a linked file from the folder of the link, so an extension link to a hook folder fails with `Cannot find module './core.ts'`. To turn a hook off, remove its lines.

## omp code goes in `omp.ts`

**Decision:** code that omp needs and pi does not goes in the `omp.ts` of the hook, which imports the shared code from `pi.ts`, by the rules in [`authoring.md`](authoring.md#omp-code). omp loads `omp.ts` after `pi.ts` when it adds to it, and in place of `pi.ts` when the `pi.ts` handler must not run in omp. **Why:** you can see and track the omp fixes apart from the pi code, with `fd omp.ts` and the git log of the `omp.ts` files, and no code exists twice in one hook. **Cost:** omp loads up to 2 files for each hook, and each `omp.ts` declares the omp-only event types it reads, because no omp types are installed. The omp call parsing of the 4 format and lint hooks exists in each of their `omp.ts` files, as [No shared library between hooks](#no-shared-library-between-hooks) allows.

## The commit guards are git hooks

**Decision:** on 2026-10-29, `block-secret-commits` became a git `pre-commit` hook and `block-commit-attribution` a git `commit-msg` hook, in `dot_config/git/hooks/`. The secret scan runs on every `git commit`, yours too. The attribution check runs in agent sessions only. Both fail closed when git has no `node`. The dcg pack `local.git_hooks` blocks `git commit --no-verify` and `-n` in each agent.

**Why:** both guards check only what a commit writes, and git gives a hook the exact index and message. As agent hooks, they read the command text before it ran:

- They missed a secret that `git add` staged in the same call, a message passed with `-F <file>`, and commits from scripts and aliases.
- They needed 3 adapters, and Codex did not run the attribution check.
- Claude Code and Codex started Node on each Bash call to check for a commit.
- Claude Code ran the secret scan as a command hook and not a mod, because `$.fs` cannot copy a binary file.

**Cost:** an agent can still skip the hooks in ways that the dcg pack does not catch, such as an edit of `.git/config`. A git client without `node` on its `PATH` blocks each of your commits.

## type-check-code is a command hook in Claude Code

**Decision:** the `Stop` entry in `modify_private_settings.json.tmpl` runs the `command.ts` of the hook. **Why:** a mod on `classic.Stop` loaded but did not run, because `cc-plugin-sec-default` skips user mods on `classic.*` events for a Team organization. In pi, `agent_end` sends the errors with `pi.sendMessage` and `triggerTurn`, and pi waits for `agent_end` to finish. omp does not wait for `agent_end`, so `omp.ts` returns the errors from `session_stop`, which omp waits for.

## One hook for each type checker

Replaced on 2026-11-08 by [type-check-code holds all type checkers](#type-check-code-holds-all-type-checkers).

**Decision:** `type-check-tsc` and `type-check-pyrefly` replace `type-check-all-languages`. Each hook has its own copy of the git lookup, `io.ts`, and the adapters. **Why:** the name tells which checker runs, you turn off one checker by removing one entry, and each checker gets its own 60 s limit. The two checkers shared only the changed-file lookup, about 15 lines.

**Cost:** about 100 lines that are the same in both hooks. `just hooks-check` keeps them the same: it fails when the code files of the two hooks differ in a way that `type-check.diff` does not record. A shared module was rejected because no hook imports from another hook.

**Why not Python for pyrefly:** a Python hook can only be a command hook, so pi and omp would lose the check, and the hooks would need a second runtime. [`hook-alternatives.md`](../research/hooks/hook-alternatives.md) found no official hook that replaces either one.

## type-check-code holds all type checkers

**Decision:** on 2026-11-08, `type-check-tsc` and `type-check-pyrefly` became `checkers/tsc.ts` and `checkers/pyrefly.ts` of `type-check-code`, with the keys `tsc` and `pyrefly`. The checkers run in parallel, and `io.ts` stops each program after 50 s, below the 60 s `timeout` of the one `Stop` entry. The old keys `agent-hook.type-check-tsc.enabled` and `agent-hook.type-check-pyrefly.enabled` no longer apply, and the code reads no alias. No repository under `~/Repositories` and no global config set them on that day.

**Why:** the [entry above](#one-hook-for-each-type-checker) gave 4 reasons for 2 hooks, and 3 no longer held. `format-code` and `lint-code` name the tools in their modules, not in the hook name. [`/toggle-hook type-check-code.tsc`](#a-tool-also-turns-off-for-one-session) and `agent-hook.type-check-code.tsc` turn off one checker without an edit of the agent config. A merge also needs no import from another hook.

The 2 cores were the same except for the command, one file filter, and the advice line. The merge removes about 550 lines: 1 set of adapters, 1 test setup, 1 README, and the `type-check.diff` check with `hook-diff.sh`. Each stop starts 1 Node process and runs the git lookup once, not twice.

**Cost:** the 2 checkers share 1 limit of 60 s, not 60 s each. In parallel, the hook takes as long as the slower checker, and a checker that runs past 50 s drops only its own result. In a repository with TypeScript and Python changes, the 2 checkers compete for the CPU. The Codex hook entries change, so you trust them again in the Codex TUI.

## go vet runs in type-check-code, and gofmt in format-code

**Decision:** on 2026-12-24, `gofmt` became a formatter of `format-code`, and `go vet` a checker of `type-check-code` with the key `go-vet`. **Why:** `gofmt` works on one file, as the other formatters. `go vet` compiles whole packages, and [`lint-code`](#one-module-for-each-tool-in-lint-code-and-format-code) gives each linter one file. **Cost:** the first run in a module downloads and compiles its dependencies, and can pass the 50 s limit. **Rejected:** `golangci-lint`, because it needs a configuration for each repository.

## Each hook name says what it covers

**Decision:** `format-prettier` replaces `format-all-languages`, and `lint-code` replaces `lint-all-languages` and stays one hook. **Why:** neither hook covered all languages. Prettier formats only its own languages, not Python, shell, or Terraform. The lint hook runs 5 tools on Python, JS/TS, shell, and YAML, so a name after one tool does not fit, and `lint-code` pairs with `lint-prose`. A split by language would make about 4 copies of the adapters and the test setup, as the type-check split did.

**Cost:** a rename changes the Codex hook entries, so you must trust them again in the Codex TUI.

## terraform fmt runs in a format hook, not in the lint hook

**Decision:** `format-terraform`, now [`format-code`](#format-code-holds-the-formatters-that-are-not-prettier), runs `terraform fmt` on each changed `.tf` and `.tfvars` file, and `lint-code` no longer checks Terraform. **Why:** `terraform fmt` is a formatter. As `terraform fmt -check -diff` in the lint hook, it blocked the call and the model fixed the spaces by hand, which cost a turn. As a format hook, it fixes the file and the model gets no message, as with `format-prettier` and `format-org-tables`.

**Cost:** a new hook folder with its own adapters and test, about 300 lines that copy `format-org-tables`. Nothing reports a Terraform file that does not parse: `terraform validate` and tflint check a whole module, not one file.

## tflint runs in the lint hook

**Decision:** on 2026-10-21, `lint-code` runs tflint on each changed `.tf` file, in the folder of the file, with `--filter=<file>`. **Why:** tflint finds errors that `terraform fmt` does not, such as an unknown AWS instance type, and it reports a file that does not parse. The [entry above](#terraform-fmt-runs-in-a-format-hook-not-in-the-lint-hook) rejected tflint because it checks a whole module, but `--filter` keeps the issues of one file. **Cost:** about 200 ms for each `.tf` edit with the `aws` and `azurerm` plugins. Each machine needs `tflint --init` once, and a plugin that is not installed makes the hook skip the file and show a `Lint coverage incomplete` notice with the tflint error.

## format-code holds the formatters that are not Prettier

Replaced on 2026-11-08 by [format-code holds all formatters](#format-code-holds-all-formatters).

**Decision:** on 2026-10-21, `format-terraform` became `format-code`, with a table of formatters in `core.ts`: `terraform fmt` for `.tf` and `.tfvars`, and shfmt for `.sh` and `.bash`. **Why:** each formatter runs one command on one file and prints the name of a changed file, so a new formatter is one row and not a new folder with about 300 lines of adapters and test, as [`lint-code`](#each-hook-name-says-what-it-covers) does for linters. **Cost:** a formatter has no session toggle of its own, only a [repository key](#advisory-hooks-also-turn-off-per-repository-through-git-config). The rename changes the Codex hook entries, so you trust them again in the Codex TUI. `format-prettier` and `format-org-tables` stay apart, because each finds the files of a Bash call in its own way.

## One module for each tool in lint-code and format-code

**Decision:** on 2026-11-08, each linter of `lint-code` and each formatter of `format-code` moved to its own module in `linters/` or `formatters/`, not to its own hook, and yamllint and ansible-lint share `linters/yaml.ts`. **Why:** the tools differ in how they build a command and read its output, not in when they run, how they select files, or what the model sees. 8 hooks would copy that shared flow (4 agent adapters, the correction flow, file selection, and the amend hint), and the copies can drift. yamllint and ansible-lint share a module because each YAML file goes to exactly one of them, and ansible-lint reads the yamllint config.

**Cost:** a tool that needs a different event or output to the model must move to its own hook. A tool got a session toggle of its own on the same day, see [A tool also turns off for one session](#a-tool-also-turns-off-for-one-session).

## format-code holds all formatters

**Decision:** on 2026-11-08, `format-oxfmt` and `format-org-tables` became `formatters/oxfmt.ts` and `formatters/org-tables.ts` of `format-code`, with the keys `oxfmt` and `org-tables`. The old keys `agent-hook.format-oxfmt.enabled` and `agent-hook.format-org-tables.enabled` no longer apply, and the code reads no alias.

A formatter module returns its runs for the files of a call, so oxfmt and Emacs take all their files in one run, and terraform fmt, shfmt, and ruff one file for each run. `swept` gives the extensions of a Bash call, which are Markdown only for oxfmt, and `wants` keeps Emacs away from an Org file with no table. The amend hint compares the text of each file before and after the run, for each formatter.

**Why:** the [entry above](#format-code-holds-the-formatters-that-are-not-prettier) kept the two hooks apart because each found the files of a Bash call in its own way. Since [the shared sweep](#the-format-hooks-find-the-files-of-a-shell-call-themselves) they did not, and the 3 cores were the same except for the command and two file filters. The merge removes about 1,000 lines: 2 sets of adapters, 2 copies of `sweep.ts`, and the `format.diff` check. Each Bash call runs 1 sweep and not 3, and each Codex call starts 1 Node process and not 3.

**Cost:** you set a repository key that you used again, as `/toggle-hook --repo format-code.oxfmt`. The Codex hook entries change, so you trust them again in the Codex TUI. The Codex entry has a limit of 30 s, not 20 s and 10 s for separate entries.

## track-session-changes keeps the payload code of each agent in the file of that agent

**Decision:** on 2026-11-08, the Claude Code result code (`recordTool`, `rebuildOriginal`, and its helpers) moved from `core.ts` to `claude.ts`, and `patchFiles` moved to `codex.ts`, as pi and omp already keep theirs in `pi.ts` and `omp.ts`. **Why:** `core.ts` now knows no agent, so a fix or new parsing for one agent goes in the file of that agent. The code does not go in `command.ts` or `hooks/register.ts`, because both adapters use `claude.ts`, and `command.ts` runs when the test imports it. **Cost:** `codex.ts` holds only about 25 lines, and `changedLine` stays in `core.ts` because Claude Code NotebookEdit and pi writes both use it.

## The format hooks find the files of a shell call themselves

**Decision:** on 2026-11-08, `format-oxfmt`, `format-org-tables`, and `format-code` find the files of a Bash call with one rule, in a copy of `sweep.ts` in each folder. The rule takes the paths that the command names and the changed and untracked files of each repository that the call touched, and keeps a file only if it changed after the call started. In Codex the hook runs only after the call, so a file counts if it changed in the last 120 s. `just hooks-check` failed when the 3 copies of `sweep.ts` or of `test/sweep.ts` differed, or when the adapters of the 3 hooks differed in a way that `format.diff` did not record. The same day, the 3 hooks became [one](#format-code-holds-all-formatters), so one `sweep.ts` serves all formatters, and the copies and their check are gone.

**Why:** before, each hook had its own rule. `format-code` and `format-org-tables` took only the named paths with an mtime of at most 120 s, and `format-org-tables` also followed each `cd`. `format-oxfmt` formatted each changed Markdown file of the repository, also one that changed before the call. The one rule finds a file that a script wrote, works after any `cd` in the same repository, and leaves a file that changed before the call.

**Rejected:** the log of `track-session-changes`, which `lint-prose` reads. It is exact, but a hook can read it only after `track-session-changes` wrote it. That hook must write its log after the formatters ran, so that the log holds the formatted text, see [`track-session-changes/docs/internals/implementation.md`](../../dot_claude/hooks/track-session-changes/docs/internals/implementation.md). A `PreToolUse` entry in Codex that stores the start time of each call: one more process and a state file for each Bash call.

**Cost:** `format-code` and `format-org-tables` now start 1 `git rev-parse` for each root and 2 git listings for each repository on each Bash call, as `format-oxfmt` did before. A file that another program changed during the call also counts. The 3 copies are an exception to [No shared library between hooks](#no-shared-library-between-hooks), with a check in place of the import.

## Each lint-code tool has a repo key

**Decision:** on 2026-11-08, `agent-hook.lint-code.<tool>` turns off one linter in one repository, for `ruff`, `oxlint`, `shellcheck`, `yamllint`, `ansible-lint`, and `tflint`. With `ansible-lint` off, Ansible YAML gets the yamllint checks. **Why:** a repository can have a linter that it cannot run, such as ansible-lint without its collections, and the keys also apply in the explicit full check, so CI does not fail on that linter. `CLAUDE_LINT_DISABLE` keeps its language keys, so values that are in use now still work. **Cost:** each stop runs 6 more `git config` reads, in parallel.

## rumdl checks Markdown tables and links

**Decision:** on 2026-11-16, `lint-code` runs `rumdl check --no-config --enable MD056,MD057,MD051` on each changed `.md` and `.markdown` file, with the repo key `agent-hook.lint-code.rumdl`. The rules report a table row with a wrong cell count, a relative link to a missing file, and a link to a missing heading. **Why:** an agent edit dropped one `|` from a table row, and oxfmt aligned the row and kept it one cell short, so the text showed in the wrong columns and no tool reported it. Only the author knows where the pipe belongs, so the model gets the finding and no tool fixes it: `rumdl fmt` adds an empty cell at the end of the row. The other rumdl rules stay off because their fixes change content, see [the formatter research](../research/formatting/oxfmt-and-prettier-alternatives.md).

**Cost:** one more tool to install, about 3 ms for each changed Markdown file plus the process start, and 1 more `git config` read at each stop.

## awk checks Org tables

**Decision:** on 2026-12-12, `lint-code` runs an awk program on each changed `.org` file, with the repo key `agent-hook.lint-code.awk`. It reports an empty table row and a table row without its first pipe, see [the linter page](../../dot_claude/hooks/lint-code/docs/linters/org-tables.md). **Why:** a stray insert in Emacs split the last row of a table, `org-table-align` of `format-code` aligned the damaged table, and no tool reported it. Only the author knows whether an empty row has a function, so the model gets the finding and no tool fixes it. **Rejected:** `org-lint` in a batch Emacs, which has no check for these rows and takes about 1.4 s to start.

**Cost:** about 5 ms for each changed Org file, and 1 more `git config` read at each stop. An empty row that code reads is a finding each time its file changes.

## typos reports spelling and asks for no correction

**Decision:** on 2026-12-21, `lint-code` runs `typos` once on all selected files, also the files that no linter takes, with the repo key `agent-hook.lint-code.typos` and the `CLAUDE_LINT_DISABLE` key `spell`. A finding is a notice, so no agent gets a correction request for it, but the explicit full check fails on a finding. **Why:** typos splits an identifier into words, which codespell does not, and it skips URLs, hashes, and tokens. A trial on this repository gave 8 findings in 635 files in 200 ms, and all 8 were correct text: a company name, an Azure command, letters in a fake token, and partial words that tests type. A correction request would have changed 5 test inputs.

**Cost:** one more tool to install on the host, in the sandbox image, and in the cloud bootstrap. Each stop with a changed file starts 1 more process and does 1 more `git config` read. A repository with words to accept needs a `.typos.toml`.

## The model fixes or accepts each spelling finding

**Decision:** on 2026-12-23, a `typos` finding asks the model for one correction, which replaces the notice of the [entry above](#typos-reports-spelling-and-asks-for-no-correction). The model fixes a mistake, accepts a correct word, or asks the user. Only lines that differ from HEAD count.

A word that is correct in any repository goes in `config/spelling.toml.tmpl` of `lint-code`, and a word of one repository goes in its committed `.typos.toml`. **Rejected:** an uncommitted file in each repository, because a clone, the sandbox, and a cloud session do not get it.

**Why:** the user had to process each report by hand, and old findings came back at each stop. The model reads the context, which `typos --write-changes` does not.

**Cost:** one more model turn for a stop with a finding, and 1 `git diff` for each file with a finding. The model can accept a real mistake, which the diff of the word list shows.

## doc-refs reports only documents that git knows

**Decision:** on 2026-12-24, `lint-code` looks for plain `docs/….md` paths in every file, with the repo key `agent-hook.lint-code.doc-refs` and the `CLAUDE_LINT_DISABLE` key `refs`. A path is a finding only when the repository had the document, or when the document has no such heading, see [the linter page](../../dot_claude/hooks/lint-code/docs/linters/doc-refs.md). **Why:** guides moved to another repository, and the comments that named them kept the old paths. rumdl reads only Markdown links in Markdown files. **Rejected:** lychee, which takes only links and URLs from plain text, and a finding for each missing path, which gave about 50 findings here, almost all of them correct text.

**Cost:** 1 `git diff` and 1 more `git config` read at each stop, and 2 `git grep` when a document changed, plus 1 rumdl run for each document that a path names with a heading. The full check took 0.4 seconds here.

## track-session-changes runs as a mod

**Decision:** the core is async over an `Io` object, so that Claude Code runs it as a mod. The other option was to keep `node hook.ts` as a command hook. **Why:** the mod took 9 to 30 ms for each side of a Bash call, against 27 to 57 ms for the command hook. **Cost:** the mod runs `git hash-object`, `ln`, `cp -p`, `mv`, `rm -rf`, and `sh -c 'cat >>'` for what `$.fs` cannot do. See [`track-session-changes/docs/internals/implementation.md`](../../dot_claude/hooks/track-session-changes/docs/internals/implementation.md).

## Messages for the user go to a notification

**Decision:** a message that is for the user and not for the model, such as a Vale failure in `lint-prose`, goes to `$.ui.notify` in the mod and `ctx.ui.notify` in pi. Codex keeps stderr. **Why:** a mod and a pi extension have no channel like the exit 1 stderr of a command hook. The model does not get text that it cannot fix.

## A missing node gives one warning for each session

**Decision:** each command entry starts with `command -v node >/dev/null || exit 0`, and a `SessionStart` entry in Claude Code and Codex prints a `systemMessage` when `node` cannot run a `.ts` file. **Why:** a hook that exits 0 with no `node` gives no sign, and a check for each call gives a warning for each call. The git guards are the exception: with no `node`, their hook command blocks each commit, see [The commit guards are git hooks](#the-commit-guards-are-git-hooks).

## Codex PreToolUse hooks are on

**Decision:** `dot_codex/modify_private_config.toml` removes `enabled = false` from each `pre_tool_use` entry in `hooks.state` at each apply. **Why:** `block-destructive-commands` and `enforce-cli-tools` must also run in Codex. **Cost:** the repo does not write `trusted_hash`, so you trust each changed entry once in the Codex TUI.

## The move added no hook to Codex

**Decision:** Codex runs the hooks it ran before the move. `block-commit-attribution` did not run in Codex, so it does not run there now. **Why:** the move changed the language of each hook and kept its behavior. A new Codex hook is a separate change. Since 2026-10-29, `block-commit-attribution` is a git hook, so it also covers Codex commits.

## format-staged-files runs for each agent

**Decision:** the git `pre-commit` hook moved to `dot_config/git/hooks/format-staged-files/` and runs when any agent variable is set: `CLAUDECODE=1`, `PI_CODING_AGENT=true`, `OMPCODE=1`, or `CODEX_THREAD_ID`. **Why:** before, only `CLAUDECODE=1` counted, so pi and Codex commits were not formatted. **Cost:** about 18 ms for each file and formatter, about 180 ms for a commit of 5 files.

## Advisory hooks turn off through one environment variable

**Decision:** `/toggle-hook` sets `AGENT_HOOKS_DISABLE` in the agent process, and each advisory hook reads it on each run. **Why:** a mod can change the environment of Claude Code with `$.env.set`, and an extension can change `process.env` of pi and omp. One variable then reaches the mods, the extensions, and the command hooks, with no state shared between hook folders. A setting in `settings.json` would drift from chezmoi, and stay on after the session.

**Cost:** Codex has no extension commands, so it gets the variable at launch only. The other guards have no toggle. `block-destructive-commands` is the exception described below.

**Name:** until 2026-10-21 the variable was `CLAUDE_HOOKS_DISABLE`. It got the `AGENT_` prefix of `AGENT_ALLOW_*`, because 4 agents read it. The hooks no longer read the old name.

## Advisory hooks also turn off per repository through git config

**Decision:** on 2026-10-21, `/toggle-hook --repo <hook>` writes `agent-hook.<hook>.enabled false` to `.git/config` of the session repository, and `--repo format-code.shfmt` writes `agent-hook.format-code.shfmt false`. Each advisory hook reads the key with `git config --type=bool --get` in the repository of each file, and does nothing when the key or the session variable turns it off. `format-staged-files` obeys the key, but not the session variable. The dcg pack `local.agent_hook` blocks an agent command that writes a key.

**Why:** a formatter that fights the style of a client repository is a fact about that repository, not about one session, and the variable is lost when you quit. The key is not committed, so a client repository gets no new file. The shape copies `hook.<name>.enabled` of git, and leaves room for one key for each formatter. Codex gets the key also, through `git config` in your terminal.

**Cost:** each hook starts one git process for each folder of the files it keeps, about 1 ms, and only after its cheap checks. A model can still change `.git/config` with a tool that is not Bash.

**Rejected:** a session toggle that turns on a hook that the repository turns off. It would need a second variable. The command tells you to use `--repo` instead.

## A tool also turns off for one session

**Decision:** on 2026-11-08, `/toggle-hook format-code.oxfmt` adds `format-code.oxfmt` to `AGENT_HOOKS_DISABLE`, for each tool in `PARTS`. `format-code` skips the files of a formatter that the variable names, and `lint-code` skips a linter that it names, except in the explicit full check. The list and the status line show a tool that is off for the session.

**Why:** with oxfmt and the Org table alignment in `format-code`, the session toggle of `format-oxfmt` would otherwise be lost. A formatter that fights one file is a reason to stop it for an hour, not for the whole repository.

**Cost:** each tool name is one more completion of `/toggle-hook`. `all` still flips only the hooks.

## block-destructive-commands uses the standard toggles

**Decision:** `block-destructive-commands` reads `AGENT_HOOKS_DISABLE` and `agent-hook.block-destructive-commands.enabled` on each call. It participates in `/toggle-hook` for session, repository, and global scope, including `all`, completion, and status. Claude Code and Codex use a shell wrapper that preserves the original dcg payload, output, and exit status. pi and omp check the toggles before they start dcg.

**Why:** the user needs the same off/on controls as the advisory hooks. The guard stays enabled by default, and its approval flow does not change when it is enabled.

**Cost:** while this hook is off, all dcg checks are skipped, including the pack that blocks agent writes to hook toggle keys. The other guards stay active. Use `dcg allow-once <code>` for one command instead of turning off the hook.

## block-destructive-commands is off in cloud sessions

**Decision:** on 2026-12-12, [`templates/bootstrap/claude.sh`](../../templates/bootstrap/claude.sh) writes `agent-hook.block-destructive-commands.enabled false` to the global git config at each cloud session start. The hook stays on by default on the host and in the devcontainer.

**Why this key:** all 4 adapters read it on each call, and `/toggle-hook --global` uses the same key and file, so the hook list and the status line show the state. The script runs only in a cloud session, so no other environment gets the key.

**Cost:** dcg checks no command in a Claude Code cloud session, see [The destructive command guard is off](../../templates/bootstrap/docs/implementation.md#the-destructive-command-guard-is-off).

**Rejected:** no `PreToolUse` entry in `settings.json` for a cloud session. It reaches Claude Code only, and the modify script keeps a key that `$ours` drops, so a reused container would keep the hook.

## format-oxfmt is a second hook, with one switch

Replaced on 2026-10-25 by [format-oxfmt replaces format-prettier](#format-oxfmt-replaces-format-prettier).

**Decision:** on 2026-10-23, `format-oxfmt`, now [oxfmt in `format-code`](../../dot_claude/hooks/format-code/docs/formatters/oxfmt.md), formats the files of `format-prettier` with oxfmt, as a second hook:

- It is off until `agent-hook.format-oxfmt.enabled` is `true`, in the repository or globally. Then `format-prettier` formats nothing for the same call.
- Both hooks read the key once for each call, in the session folder.
- `/toggle-hook --global` writes the key to `~/.gitconfig`.
- The two hooks share the sweep, the switch, and the amend hint in `shared.ts`, as a copy in each folder. The `format-oxfmt` check fails when the copies differ.

**Why:** oxfmt is faster and formats more file types, but it does not read `.prettierrc`, its Markdown formatter is new, and it releases each week. A separate hook lets you try it and switch back with one key, and `format-prettier` stays as it is until oxfmt replaces it. One key for both hooks means that two formatters never format one file. A Claude Code mod imports only files inside its own plugin, so a shared file outside the folders does not load. See [`oxfmt-and-prettier-alternatives.md`](../research/formatting/oxfmt-and-prettier-alternatives.md).

**Cost:** `format-prettier` starts one more `git config` for each call. A file in a second repository follows the switch of the session folder. A file with no oxfmt config gets the bundled config, not the `.prettierrc` of its project. A fix to `shared.ts` goes in both copies.

**Rejected:** oxfmt in `format-prettier`, as in the migration plan of the research: you cannot switch back with no code change. A switch for each file: both hooks would then sweep each Bash call. A choice by the presence of `.oxfmtrc.json`: you cannot try oxfmt in a repository without a new file in it.

## format-oxfmt replaces format-prettier

**Decision:** on 2026-10-25, `format-prettier` is removed, and `format-oxfmt`, now [oxfmt in `format-code`](../../dot_claude/hooks/format-code/docs/formatters/oxfmt.md), formats by default:

- `agent-hook.format-oxfmt.enabled false` turns it off in a repository or globally, as for each other advisory hook. There is no switch to Prettier.
- The sweep and the amend hint moved from `shared.ts` into `format-oxfmt/core.ts`. No hook folder holds a copy of another.
- `/toggle-hook` has no `OPT_IN` list. `--global` stays.
- `format-staged-files` runs 3 formatters, not 4.

**Why:** one formatter needs one copy of the sweep and no switch. Each call starts one `git config` less, and each commit in an agent session starts one Node process less. oxfmt also formats `.toml`, `.jsonc`, `.json5`, and `.less`. The front matter blocker of the research is gone: the 15 `argument-hint` values are in quotes since `50b4582`.

**Cost:** a project with a `.prettierrc` and no oxfmt config gets the bundled config, not its own style. Run `oxfmt --migrate prettier` there, or `/toggle-hook --repo format-oxfmt`. Without oxfmt, no formatter takes over. oxfmt is 0.x and releases each week, so mise pins `npm:oxfmt` to 0.74.0. The Codex `SessionStart` entry changed, so Codex asks you to trust it again.

**Rejected:** the switch the other way, with `format-prettier` as the fallback that a key turns on: it keeps 2 copies of `shared.ts` and a switch for a formatter that nobody runs.

## format-oxfmt uses the oxfmt defaults

**Decision:** on 2026-10-25, the bundled `config/oxfmtrc.json` (`printWidth` 80, `sortPackageJson` false) is removed. A file with no oxfmt config gets the oxfmt defaults. This replaces the first sentence of the cost above.

**Why:** you accept 100 columns everywhere. The hook no longer looks for a config above each file, and each call starts one oxfmt run, not two.

**Cost:** in a project that Prettier formats with no oxfmt config, a file that the hook formats can reflow to 100 columns, and an edit to `package.json` sorts its keys.

## Behavior that the move dropped

| Change                                                                                     | Reason                                                                             |
| ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| No Cursor output: no `{"permission": ...}` line on stdout, and no `.command` payload field | Nothing wires a hook for Cursor, and Codex reports unknown stdout as a failed hook |
| No substring pre-filter before the match                                                   | It saved a `jq` process in bash. The TypeScript matcher starts no process.         |
| No `jq` dependency                                                                         | Node parses the payload                                                            |
| A Codex call costs about 18 ms, not the 1.5 ms of the bash hook                            | Node start-up                                                                      |

## Old files leave through `.chezmoiremove`

**Decision:** `.chezmoiremove` lists each file that chezmoi deployed before and that the repo no longer has, such as the old `hook.sh` files. **Why:** `just chezmoi` then removes them on the host and in the devcontainer, with no manual step on each machine.
