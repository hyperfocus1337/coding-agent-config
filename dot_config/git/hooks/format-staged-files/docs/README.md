# format-staged-files docs

The [hook README](../README.md) tells what the hook does and how to set it up. These pages give the details.

## Usage

| Page                                  | Content                                                      |
| ------------------------------------- | ------------------------------------------------------------ |
| [Settings](usage/settings.md)         | How to turn the hook off, and which formatter settings apply |
| [Failure behavior](usage/failures.md) | What happens when `node` is missing or a run fails           |

## Internals

Technical details for an agent or a person who changes the hook. You do not need them to use it.

| Page                                          | Content                                                                  |
| --------------------------------------------- | ------------------------------------------------------------------------ |
| [Architecture](internals/architecture.md)     | The two git config entries, and the steps of a run                       |
| [Implementation](internals/implementation.md) | Why the hook runs before the commit, partly staged files, and the limits |
| [Testing](internals/testing.md)               | How to run the tests and what they cover                                 |
| [Research](internals/research.md)             | How often the model had to amend, and the cost                           |
