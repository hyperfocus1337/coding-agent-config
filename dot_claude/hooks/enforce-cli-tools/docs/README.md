# enforce-cli-tools docs

The [hook README](../README.md) tells what the hook does and how to set it up. These pages give the details.

## Usage

| Page                                  | Content                                                           |
| ------------------------------------- | ----------------------------------------------------------------- |
| [What it blocks](usage/matching.md)   | How the hook finds the command, with examples, and the known gaps |
| [Messages](usage/messages.md)         | The message to the model, and the exit codes                      |
| [Settings](usage/settings.md)         | Rules, how to allow a tool, and how to turn the hook off          |
| [Failure behavior](usage/failures.md) | What happens when an adapter or the rules file fails              |

## Internals

Technical details for an agent or a person who changes the hook. You do not need them to use it.

| Page                                          | Content                                                                     |
| --------------------------------------------- | --------------------------------------------------------------------------- |
| [Architecture](internals/architecture.md)     | Adapters and the role of each file                                          |
| [Implementation](internals/implementation.md) | The order of the matcher passes, and why this is not a permissions rule     |
| [Testing](internals/testing.md)               | How to run the tests and what they cover                                    |
| [Research](internals/research.md)             | Time and tokens for each call, and why the hook blocks and does not rewrite |
