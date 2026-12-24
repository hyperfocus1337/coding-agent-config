# block-destructive-commands docs

The [hook README](../README.md) tells what the hook does and how to set it up. These pages give the details.

## Usage

| Page                                   | Content                                                                 |
| -------------------------------------- | ----------------------------------------------------------------------- |
| [Install](usage/install.md)            | Where mise pins dcg, why the hooks use a fixed path, and how to upgrade |
| [Approve a command](usage/approval.md) | What happens on a retry in each agent, and when you get a prompt        |
| [Settings](usage/settings.md)          | How to turn the hook off, and where the dcg rules are                   |
| [Failure behavior](usage/failures.md)  | Why a failure blocks the command, for each agent                        |

## Internals

Technical details for an agent or a person who changes the hook. You do not need them to use it.

| Page                                      | Content                                                                |
| ----------------------------------------- | ---------------------------------------------------------------------- |
| [Architecture](internals/architecture.md) | Adapters, how pi, omp, and Freehand run dcg, and the role of each file |
| [Testing](internals/testing.md)           | How to run the tests and what they cover                               |
