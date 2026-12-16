---
name: hooks-review
description: Review the agent hooks and the git hooks with parallel subagents for one focus per run (failure, bypass, wiring, drift, or a focus of repo-review), and fix what a test confirms.
argument-hint: "[all|bugs|failure|bypass|wiring|drift|speed|rules|simplify|gaps] [unit path ...]"
disable-model-invocation: true
---

Review the named hook units, or all of them, for one focus, and fix each confirmed finding. Do the steps and the subagent rules of `.claude/skills/repo-review/SKILL.md`, with the changes below. The first word after the skill name is the focus, `all` by default. With `all`, each agent does the five rows of the table below in table order.

## Changes to repo-review

- **Units.** A unit is one child directory of `dot_claude/hooks` or `dot_config/git/hooks`, or `dot_codex/hooks`.
- **Foci.** A focus of repo-review (`bugs`, `speed`, `rules`, `simplify`, `gaps`) uses its row in repo-review. The other foci use the rows below. `docs/reviews/reviewed.tsv` is the record of both skills, so a `bugs` pass of either skill counts for both. With `all`, add one line for each row.
- **Size.** With `all`, give each agent about 1,500 source lines.
- **Facts.** For `drift` and `all`, do the "Facts" step below after the baseline and before the fan-out, and give each agent the path of its output.
- **Apply.** After the commits of the check step, apply the changes as `.claude/rules/apply.md` says.

| Focus     | Find                                                                                                                                                                                                                                                                                                                                                       | Confirmed when                                                                                                                                                   |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bugs`    | The row of repo-review                                                                                                                                                                                                                                                                                                                                     | The row of repo-review                                                                                                                                           |
| `failure` | What the hook does outside the normal case: empty or malformed stdin JSON, a missing tool or `node`, a file outside git, a path with spaces or a leading `-`, a large diff, a slow tool, two sessions at the same time. A finding is a hang, a crash, or a result that differs from "Fail open or fail closed, on purpose" in `dot_claude/hooks/README.md` | A new test is red before the fix and green after                                                                                                                 |
| `bypass`  | Guards only (a hook that blocks): an input that the guard must block and lets through, such as quotes, escapes, `env`, `command` or `sh -c` wrappers, subshells, variables, here-documents, `git -c`, `-n`, another tool name that runs the same action, or an encoded secret. The other units are complete with no finding                                | A new test case with the input is red before the fix and green after. A bypass through a path that the hook does not see, such as another event, is an open item |
| `wiring`  | Each difference between the hook README, the table in `dot_claude/hooks/README.md`, and the registrations: `dot_claude/modify_private_settings.json.tmpl`, `dot_codex/modify_hooks.json`, `dot_pi/agent/modify_settings.json`, `dot_config/git/config`, `private_dot_freehand/modify_config.json`, `.chezmoiignore` and the `hooks/hooks.json` of the mod  | The documents and the registrations agree, and the unit tests stay green. When the code does not handle an event that a document names, fix the document         |
| `drift`   | Each event, payload field, matcher, tool name and exit code that the unit uses, and that a release after the version in `docs/hooks/platforms.md` changed or removed. Also each fact of `platforms.md` and `docs/hooks/gaps.md` about the unit that such a release made stale                                                                              | A line of the release notes or of the installed types shows the change, and the unit tests stay green                                                            |

## Facts

Write the release notes of each agent after the version in the first paragraph of `docs/hooks/platforms.md` to one file per agent in the scratchpad directory. Get the installed version with `<agent> --version`. Done when each agent has a file, or an open item that says why it has none.

- Claude Code: `gh api repos/anthropics/claude-code/contents/CHANGELOG.md -H 'Accept: application/vnd.github.raw'`, cut at the tested version. The installed types are in `~/.claude/hooks/*/.claude-plugin/types/claude-code/`.
- Codex: `gh release view <tag> -R openai/codex` for each release from `gh release list -R openai/codex` after the tested version. Read stable releases only.
- pi: `/pi-extension-review` covers the pi API. Give the agents the newest report in `dot_pi/agent/docs/extension-reviews/`.
- omp and Freehand: the changelog or the releases of the source repository of the installed package.
