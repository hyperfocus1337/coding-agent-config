# toggle-hook docs

The [hook README](../README.md) tells what the hook does and how to set it up. These pages give the details.

## Usage

| Page                                  | Content                                                                        |
| ------------------------------------- | ------------------------------------------------------------------------------ |
| [The command](usage/command.md)       | Each argument, the completion, the list, and the status line                   |
| [Supported hooks](usage/hooks.md)     | The hooks and tools that have a toggle, and the guards that do not             |
| [Settings](usage/settings.md)         | The session, repository, and global scopes, and how to set the values yourself |
| [Failure behavior](usage/failures.md) | What happens when a write fails or git is missing                              |

## Internals

Technical details for an agent or a person who changes the hook. You do not need them to use it.

| Page                                      | Content                                                                   |
| ----------------------------------------- | ------------------------------------------------------------------------- |
| [Architecture](internals/architecture.md) | Adapters, the role of each file, and why the model cannot use the command |
| [Testing](internals/testing.md)           | How to run the tests and what they cover                                  |
