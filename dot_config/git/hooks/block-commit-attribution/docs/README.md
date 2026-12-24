# block-commit-attribution docs

The [hook README](../README.md) tells what the hook does and how to set it up. These pages give the details.

## Usage

| Page                                  | Content                                                   |
| ------------------------------------- | --------------------------------------------------------- |
| [What it checks](usage/checks.md)     | When the hook runs, which line it blocks, and what passes |
| [Settings](usage/settings.md)         | How to turn the hook off, and why an agent cannot         |
| [Failure behavior](usage/failures.md) | What happens when `node` is missing or too old            |

## Internals

Technical details for an agent or a person who changes the hook. You do not need them to use it.

| Page                                          | Content                                                             |
| --------------------------------------------- | ------------------------------------------------------------------- |
| [Architecture](internals/architecture.md)     | The git config entry, the steps of a run, and the role of each file |
| [Implementation](internals/implementation.md) | Why this is a git hook and not an agent hook                        |
| [Testing](internals/testing.md)               | How to run the tests and what they cover                            |
