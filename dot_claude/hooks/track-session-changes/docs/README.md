# track-session-changes docs

The [hook README](../README.md) tells what the hook does and how to set it up. These pages give the details.

## Usage

| Page                                  | Content                                                               |
| ------------------------------------- | --------------------------------------------------------------------- |
| [Recorded changes](usage/changes.md)  | The tools and events that the hook logs, failed calls, and the limits |
| [The command](usage/command.md)       | The rules of `/session-changes`: what it compares, paths, and limits  |
| [The log](usage/log.md)               | The place and the fields of the log, and the blobs beside it          |
| [Settings](usage/settings.md)         | Which folders of a shell command the hook snapshots, and the cost     |
| [Failure behavior](usage/failures.md) | What happens when a snapshot or an adapter fails                      |

## Internals

Technical details for an agent or a person who changes the hook. You do not need them to use it.

| Page                                          | Content                                                             |
| --------------------------------------------- | ------------------------------------------------------------------- |
| [Architecture](internals/architecture.md)     | Adapters, the snapshot state, and the role of each file             |
| [Implementation](internals/implementation.md) | How a snapshot works, and how the hook finds the line and the blobs |
| [Improvements](internals/improvements.md)     | Proposed changes that are not decided yet                           |
| [Testing](internals/testing.md)               | How to run the tests and what they cover                            |
| [Research](internals/research.md)             | What each adapter costs, and the options not taken                  |
