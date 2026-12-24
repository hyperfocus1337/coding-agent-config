# lint-prose docs

The [hook README](../README.md) tells what the hook does and how to set it up. These pages give the details.

## Usage

| Page                                  | Content                                                                           |
| ------------------------------------- | --------------------------------------------------------------------------------- |
| [Files](usage/files.md)               | The files that the hook checks and skips, shell calls, and the changed paragraphs |
| [Messages](usage/messages.md)         | What the model gets, what you get, and why an alert comes only once               |
| [Settings](usage/settings.md)         | How to turn the hook off for a session, a repository, or all sessions             |
| [Failure behavior](usage/failures.md) | What happens when Vale or its config is missing, or an adapter fails              |

The rules have their own page, the [`styles` README](../../../../dot_config/vale/styles/README.md).

## Internals

Technical details for an agent or a person who changes the hook. You do not need them to use it.

| Page                                          | Content                                                          |
| --------------------------------------------- | ---------------------------------------------------------------- |
| [Architecture](internals/architecture.md)     | Adapters, the steps of a run, and the role of each file          |
| [Implementation](internals/implementation.md) | Why the hook works this way, and what Vale counts in each format |
| [Testing](internals/testing.md)               | How to run the tests and what they cover                         |
