# Spelling: typos

[typos](https://github.com/crate-ci/typos) reads every file that the hook selects, in one run. This includes a file that no linter takes, such as `.toml`, `.json`, or a `Justfile`. It reports a word that is on its list of known misspellings. It splits an identifier into its words before it looks, so it also finds a misspelled word inside a `snake_case` or `camelCase` name. It also reads the file names.

## The model decides

typos does not know the context, so the hook sends each finding to the model one time, with the request to fix the word, to accept it, or to ask the user. The model gives one line for each decision. `typos --write-changes` does not run, because it also changes correct text.

| Entry point                     | What a finding does                                                 |
| ------------------------------- | ------------------------------------------------------------------- |
| First stop                      | The model gets the findings and the request, with the lint errors   |
| Next stop                       | The report shows the findings that remain, with no request          |
| `repository.ts --changed`       | The findings and the request go to stderr, and the exit status is 1 |
| `repository.ts`, the full check | The findings are in the result, and the exit status is 1            |

Only the full check reports each line and the file names. The other entry points report the lines that differ from HEAD, and all lines of a file that is not in HEAD.

The request says that a finding is often correct text. The reason is a trial on this repository on 2026-12-21. typos 1.53.0 read 635 files in 200 ms and gave 8 findings, and all 8 were correct text: a company name, an Azure command, letters in a fake token, and partial words that tests type.

## Accept a word

| The word is correct                          | Place                                                          |
| -------------------------------------------- | -------------------------------------------------------------- |
| In any repository, such as a package name    | [`config/spelling.toml.tmpl`](../../config/spelling.toml.tmpl) |
| Only in this repository                      | `extend-words` in the `.typos.toml` of the repository          |
| Only in one place, or it is a short fragment | `extend-ignore-re` in the `.typos.toml` of the repository      |

The hook passes the shared list with `-c`. typos runs in the repository root and also reads the `.typos.toml` there, so both count. Commit the `.typos.toml`: a clone, the sandbox, and a cloud session do not get a file that is not in Git.

chezmoi deploys the shared list. Its header names the source file and the command that applies it. After a change on the host, the sandbox needs its own apply.

To accept a word, give it as its own correction, in lower case. Do not accept a short fragment such as `ot` as a word, because typos then no longer reports it as a mistake for `to`:

```toml
[default]
# A column name in a table.
extend-ignore-re = ['\| ot \|']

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

- A finding that the model leaves for you comes back after each of your messages, until you fix the word, accept it, or commit the line.
- The changed lines include uncommitted work from before the session, so the model can also fix a word that you wrote.
- A misspelled file name is only in the full check, because the `brief` format does not tell which file it is.
- typos does not read a file with a newline in its name.
- A typos that cannot start, or that stops on a broken config, gives a coverage notice and no findings.
