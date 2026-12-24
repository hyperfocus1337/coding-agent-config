# block-secret-commits docs

The [hook README](../README.md) tells what the hook does and how to set it up. These pages give the details.

## Usage

| Page                                    | Content                                                                            |
| --------------------------------------- | ---------------------------------------------------------------------------------- |
| [What it checks](usage/checks.md)       | Which files and names block, and the known gaps                                    |
| [Install betterleaks](usage/install.md) | How to install the scanner on macOS and in the devcontainer                        |
| [Messages](usage/messages.md)           | What the block messages and the warning hold                                       |
| [Overrides](usage/overrides.md)         | How to commit a file that the hook blocks                                          |
| [Settings](usage/settings.md)           | How to turn the hook off, change the name rules, or use the config of a repository |
| [Failure behavior](usage/failures.md)   | Which failures block the commit and which let it through                           |

## Internals

Technical details for an agent or a person who changes the hook. You do not need them to use it.

| Page                                          | Content                                                             |
| --------------------------------------------- | ------------------------------------------------------------------- |
| [Architecture](internals/architecture.md)     | The git config entry, the steps of a run, and the role of each file |
| [Implementation](internals/implementation.md) | The reason for each decision                                        |
| [Testing](internals/testing.md)               | How to run the tests and what they cover                            |
| [Research](internals/research.md)             | The measurements, and the alternatives that were rejected           |
