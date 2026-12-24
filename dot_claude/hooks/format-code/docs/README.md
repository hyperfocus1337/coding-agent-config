# format-code docs

The [hook README](../README.md) tells what the hook does and how to set it up. These pages give the details.

## Usage

| Page                                  | Content                                                                               |
| ------------------------------------- | ------------------------------------------------------------------------------------- |
| [Files](usage/files.md)               | The files that the hook formats, skips, and misses                                    |
| [Settings](usage/settings.md)         | How to turn off the hook or one formatter, for a session, a repository, or an agent   |
| [Amend hint](usage/amend-hint.md)     | The message to the model when a commit holds an unformatted file                      |
| [Failure behavior](usage/failures.md) | What happens when a formatter is missing, a file does not parse, or a run is too long |

## Formatters

What is different for each formatter, and how you configure it. `terraform fmt` and `gofmt` have no page, because the hook runs them with no configuration.

| Page                                   | Content                                                            |
| -------------------------------------- | ------------------------------------------------------------------ |
| [oxfmt](formatters/oxfmt.md)           | Extensions, the Markdown-only Bash sweep, config, and ignore rules |
| [Org tables](formatters/org-tables.md) | How Emacs aligns the tables, and what it leaves unchanged          |
| [shfmt](formatters/shfmt.md)           | The style with and without an `.editorconfig`                      |
| [ruff format](formatters/ruff.md)      | Config, excluded files, and why imports stay unsorted              |

## Internals

Technical details for an agent or a person who changes the hook. You do not need them to use it.

| Page                                          | Content                                                                         |
| --------------------------------------------- | ------------------------------------------------------------------------------- |
| [Implementation](internals/implementation.md) | The Bash sweep, the events, and why the hook runs after each call               |
| [Architecture](internals/architecture.md)     | Adapters, the steps of a run, how to add a formatter, and the role of each file |
| [Code mode](internals/code-mode.md)           | How the files of a `REPL` block get their format, with measurements and limits  |
| [Testing](internals/testing.md)               | How to run the tests and what they cover                                        |
| [Research](internals/research.md)             | Run times, Emacs measurements, and other hooks                                  |
