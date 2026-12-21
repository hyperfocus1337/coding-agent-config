# Spelling: typos

[typos](https://github.com/crate-ci/typos) reads every file that the hook selects, in one run. This includes a file that no linter takes, such as `.toml`, `.json`, or a `Justfile`. It reports a word that is on its list of known misspellings. It splits an identifier into its words before it looks, so it also finds a misspelled word inside a `snake_case` or `camelCase` name. It also reads the file names.

## A report, not a lint error

A finding is a notice. No agent gets a correction request for it.

| Entry point                     | What a finding does                                                                                        |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Stop hook                       | The report goes where the coverage notices go, and the agent stops as usual                                |
| Stop hook with lint errors      | The model gets the report with the lint errors. The first line says that the report asks for no correction |
| `repository.ts --changed`       | The report goes to stderr and does not change the exit status                                              |
| `repository.ts`, the full check | The report is in the result, and the exit status is 1                                                      |

The reason is a trial on this repository on 2026-12-21. typos 1.53.0 read 635 files in 200 ms and gave 8 findings, and all 8 were correct text: a company name, an Azure command, letters in a fake token, and partial words that tests type. A correction request would have changed 5 test inputs.

## Accept a word

typos runs in the repository root and reads the `.typos.toml` there. To accept a word, give it as its own correction, in lower case:

```toml
[default.extend-words]
# A partial word that a test types.
hel = "hel"

[files]
extend-exclude = ["vendor/"]
```

`extend-exclude` leaves out files and folders. The hook passes `--force-exclude`, so the list also counts for a file that the hook gives by name. The [typos reference](https://github.com/crate-ci/typos/blob/master/docs/reference.md) lists the other keys.

This repository uses the name `.typos.toml`, because chezmoi does not deploy a file in the source root whose name starts with a dot.

## Turn it off

- **Repository:** `/toggle-hook --repo lint-code.typos`, or set Git config `agent-hook.lint-code.typos` to `false`. This also counts for the full check.
- **Session:** `AGENT_HOOKS_DISABLE=lint-code.typos` at launch.
- **All sessions:** add `spell` to `CLAUDE_LINT_DISABLE`.

## Limits

- The stop hook gives typos the whole changed file. An old finding in that file comes back at each stop, until you fix the word or accept it.
- typos does not read a file with a newline in its name.
- A typos that cannot start, or that stops on a broken config, gives a coverage notice and no report.
