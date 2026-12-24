# lint-code docs

The [hook README](../README.md) tells what the hook does and how to set it up. These pages give the details.

## Usage

| Page                                               | Content                                                                           |
| -------------------------------------------------- | --------------------------------------------------------------------------------- |
| [Correction and verification](usage/correction.md) | What the model gets at the first stop, and what you get after it                  |
| [Repository check](usage/repository-check.md)      | How to check a whole repository, or only the changed files, from the command line |
| [Settings](usage/settings.md)                      | How to turn off the hook, one tool, or one language                               |
| [Failure behavior](usage/failures.md)              | Time limits, missing tools, and what omp does not show                            |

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

| Page                                          | Content                                               |
| --------------------------------------------- | ----------------------------------------------------- |
| [Architecture](internals/architecture.md)     | Adapters, and the role of each file and module        |
| [Implementation](internals/implementation.md) | File selection, correction flow, and process failures |
| [Testing](internals/testing.md)               | How to run the tests and what they cover              |
| [Research](internals/research.md)             | Tool choices and timings                              |
