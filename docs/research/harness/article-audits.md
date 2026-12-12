# Harness audits against published guidance

This page records each time the harness of this repository was checked against an article of the claude.dev blog: the article, the method, what changed, and what stays open. The harness is the text and code that this repository puts around a coding agent: the rules, skills, commands, prompt snippets, hooks, and settings.

An audit records what was true on its date. A new model release moves the right amount of structure, so run the audits again after one. [Run an audit again](#run-an-audit-again) gives the commands.

| Date       | Article                                                                                                                              | Method                                            |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| 2026-12-08 | [The new rules of context engineering](https://claude.dev/blog/the-new-rules-of-context-engineering-for-claude-5-generation-models/) | The agent compared the always-loaded text by hand |
| 2026-12-12 | [Unhobbling agent harnesses](https://claude.dev/blog/unhobbling-agent-harnesses/)                                                    | The 3 audit commands that the article names       |

## 2026-12-08: context engineering

The article says to move judgement from the prompt to the model: remove a rule that the model follows by default, and put a tool instruction in the tool. The audit read only the always-loaded text: the rules, `CLAUDE.md`, and the skill descriptions. It did not read the skill bodies or the hook messages.

| Finding                                                                             | Result                                                                                                  | Commit    |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | --------- |
| `rules/code.md` had a fixed one-line comment rule                                   | Replaced: match the structure, comment density, naming, and idiom of the surrounding code               | `cf060ac` |
| `rules/code.md` had 13 directives, and the model follows several by default         | Cut from 506 to 364 words. The `shortcut:` marker, placeholder names, Limits, and Report stayed         | `cf060ac` |
| `rules/tools.md` repeated the instructions of the Context7 MCP server               | Removed                                                                                                 | `cf060ac` |
| `rules/tools.md` held a 5-step procedure that applies only after a dcg block        | Moved into the denial message of `block-destructive-commands`, so the model reads it only after a block | `66c6b89` |
| The descriptions of `install-agent-resources` and `organize` listed trigger phrases | Cut from about 900 to 340 characters, and from 635 to 245                                               | `634b9bb` |
| `rules/README.md` gave a stale word budget                                          | Corrected                                                                                               | `cf060ac` |
| The description of `meeting-summarizer` is long                                     | No change: the skill sets `disable-model-invocation`, so its description never loads                    | None      |

## 2026-12-12: unhobbling agent harnesses

The article names structure that a newer model no longer needs: verification rituals, fixed process steps, mandatory delegation, emphasis words, and hidden resource limits. It points to 3 commands, and each one ran in a nested session that could not edit files:

- `/doctor prompt-audit` reads the instruction files, skills, and commands.
- `/claude-api prompt-audit` reads the same text plus the prompts in request code.
- `/claude-api harness-audit` reads the hook, mod, and extension code.

No audit found a high-confidence problem in the always-loaded rules, the output styles, or the stop-time lint and type checks.

### Fixed

| Finding                                                                                                  | Result                                                                                  |
| -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `commands/git/worktrees/cleanup.md` named `/branches`, which does not exist                              | Names `/git:branches:cleanup`                                                           |
| The `enforce-cli-tools` denial told the model to set `AGENT_ALLOW_CLI_TOOLS`, which only the user can do | Says that the user sets the variable at launch, and that a command prefix has no effect |
| The pi result of `lint-prose` did not say that the write succeeded                                       | Says that the call ran and its files are written                                        |
| The `orchestrator-mode` and `delegate-exploration` snippets made delegation mandatory                    | Each says when a subagent pays, and when to read a file directly                        |
| `commands/code/cleanup/dead-code.md` was a fixed 6-step script that named 2 TypeScript tools             | A goal with constraints. The test run before and after each deletion stayed             |
| `Do NOT` in `issues/improve-issue-in-place.md` and `ONLY` in the `push-after-review-fixes` snippet       | Plain wording                                                                           |
| `type-check-code` skipped a checker that ran past 50 s with no output                                    | Gives a coverage notice that asks for no correction                                     |
| `.claude/rules/apply.md` named 3 of the 7 `dot_*/` directories                                           | Covers each `dot_*/` directory                                                          |

### Open

| Finding                                                                                                                            | What it needs                                                              |
| ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| The `enforce-cli-tools` denial names `.agent-allow-cli-tools` to the model, which can write that file                              | A decision: may the model add a tool to the file                           |
| The pi extensions `tool-overview` (256 tokens) and `session-name` (512 tokens) cap the output, measured only on a non-Claude model | A count of the requests that end on the cap, on a Claude model             |
| The 5 `install-*` skills link to `docs/` and `templates/`, which `.chezmoiignore` keeps out of `$HOME`                             | A decision: remove the links, or name the paths from the config repository |
| `lint-prose` gives its alerts after each call, and the code lint waits for the stop                                                | A count of the alerts for each session, before a move to the stop          |
| The `FALLBACK` message of `block-destructive-commands` gives no rule and no next step                                              | A better message. It shows only when dcg exits 1 with no output            |
| The pi `claude-rules` extension sends a scoped rule once, and compaction can drop it                                               | A check of how pi compacts                                                 |
| `issues/improve-issue-in-place.md` asks for an analysis step and a second `gh issue view`                                          | A test of the command without both parts                                   |
| The `technical-writing` checklist sets hard sentence limits                                                                        | A test. These are the STE limits, and the skill loads only on request      |
| `meeting-summarizer` and `organize` list trigger phrases that no router reads                                                      | Low value: the text loads only after the skill is selected                 |

### Limits

- No audit ran a prompt or a hook, so no change has a measured effect. The repository has no eval for agent behavior.
- The audit commands skip settings files, so they did not read the hook matchers, timeouts, model, or effort level.
- The commands read the `git` commands and the bodies of the `install-*` skills only in part.

## Run an audit again

The default `claude` mode adds `settings-minimal.json`, which turns off the bundled skills, and `claude-api` is one of them. Start `claude-full` in this repository and type one command for each session:

```text
/doctor prompt-audit
/claude-api prompt-audit
/claude-api harness-audit
```

From a session in the default mode, or from a script, start a nested session that turns the bundled skills on and cannot edit files:

```sh
claude -p "/claude-api harness-audit Report findings only. Do not edit, create, or delete any file." \
  --settings '{"disableBundledSkills":false}' \
  --disallowedTools Edit Write NotebookEdit
```

Each run took about 5 minutes on 2026-12-12 with Claude Code 2.1.346. Check each finding against the code before you fix it, and add a dated section to this page with the fixed and the open findings.
