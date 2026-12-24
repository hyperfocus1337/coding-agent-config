# type-check-code docs

The [hook README](../README.md) tells what the hook does and how to set it up. These pages give the details.

## Usage

| Page                                  | Content                                                                 |
| ------------------------------------- | ----------------------------------------------------------------------- |
| [When it checks](usage/checks.md)     | When a checker starts, what it reads, and what the hook skips           |
| [Messages](usage/messages.md)         | What the model gets, what you get, and the exit codes                   |
| [Settings](usage/settings.md)         | How to turn off the hook or one checker                                 |
| [Failure behavior](usage/failures.md) | What happens when a checker is missing or too slow, or an adapter fails |

## Checkers

| Page                           | Content                                               |
| ------------------------------ | ----------------------------------------------------- |
| [tsc](checkers/tsc.md)         | The projects that it checks, and the `tsc` binary     |
| [pyrefly](checkers/pyrefly.md) | The Python environment and import roots that it needs |
| [go vet](checkers/go-vet.md)   | The modules that it checks, and the slow first run    |

## Internals

Technical details for an agent or a person who changes the hook. You do not need them to use it.

| Page                                          | Content                                                                 |
| --------------------------------------------- | ----------------------------------------------------------------------- |
| [Architecture](internals/architecture.md)     | Adapters, the steps of a run, the loop guard, and the role of each file |
| [Implementation](internals/implementation.md) | Why the hook runs at a stop, and why it is not a mod in Claude Code     |
| [Testing](internals/testing.md)               | How to run the tests and what they cover                                |
