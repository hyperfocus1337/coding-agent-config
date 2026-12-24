# lint-code docs

The [hook README](../README.md) tells what the hook does and how to set it up. These pages give the details.

## Linters

What each linter reports, and how you configure it.

| Page                                           | Content                                                                         |
| ---------------------------------------------- | ------------------------------------------------------------------------------- |
| [Python](linters/ruff.md)                      | ruff: its flags and where it finds its configuration                            |
| [JavaScript and TypeScript](linters/oxlint.md) | oxlint: why a warning fails the check, and where it finds its configuration     |
| [Shell](linters/shellcheck.md)                 | shellcheck: the files it takes, chezmoi templates, and configuration            |
| [YAML](linters/yaml.md)                        | yamllint and ansible-lint: configuration discovery, routing, and Helm templates |
| [Terraform](linters/tflint.md)                 | tflint: module directory and configuration                                      |
| [Markdown](linters/markdown.md)                | rumdl: the 17 rules it runs and why the other rules stay off                    |
| [Org tables](linters/org-tables.md)            | awk: the 2 kinds of damaged table row it reports, and the rows it leaves        |
| [Document paths](linters/doc-refs.md)          | doc-refs: the dead paths and headings it reports, and its limits                |
| [Spelling](linters/typos.md)                   | typos: how the model decides on a finding, and where an accepted word goes      |

## Internals

Technical details for an agent or a person who changes the hook. You do not need them to use it.

| Page                                          | Content                                                                  |
| --------------------------------------------- | ------------------------------------------------------------------------ |
| [Implementation](internals/implementation.md) | Module boundaries, file selection, correction flow, and process failures |
| [Testing](internals/testing.md)               | How to run the tests and what they cover                                 |
| [Research](internals/research.md)             | Tool choices and timings                                                 |
