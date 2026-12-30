# The /session-changes command

## What it compares

The command compares the text of each file before its first change in the [log](log.md) with its text after the last one. So the diff covers the whole session, also after a commit. A file that the session made and deleted again, or changed back to its old text, is not in the list.

- **`+` and `-`:** the added and removed lines. A file with no number has no changed line, such as after a `chmod`, or the log does not hold its text, see [Blobs](log.md#blobs).
- **`binary`:** git finds no text in the file.
- **`*` and `uncommitted`:** the file differs from the last commit of its repository now, for any reason. A git-ignored file and a file outside every repository get no mark.
- **`HEAD moved`:** a shell call moved `HEAD` of the repository, for example with a commit, and the session changed no file there.

## Sections

The list has up to three sections, each with its number of places. A section with no places does not show. The places of a section sort by path.

- **`Repositories`:** each other repository.
- **`Temporary repositories`:** a repository below `/tmp`, `/var/tmp`, or `/var/folders`, also with `/private` before it. An agent usually makes one for a check. The path decides, so a repository that you made there is in this section too.
- **`Outside a repository`:** each folder with a changed file that is in no repository.

## Paths of --diff

The path can be absolute, start with `~`, or be relative. A relative path counts from the working directory first. When no changed file matches there, it counts from each place in the list, so you can copy a name from `--files`. Do not put quotes around a path with spaces.

## Limits

- The [limits of the log](changes.md#limits) apply. After `/clear` or `/new`, the list starts empty.
- A shell command that deletes a file outside every repository is not in the log, so the file stays in the list.
- When another session or your editor changes a file between two changes of this session, the diff holds those lines too.
- A write by you or another program after the last change of the session is not in the diff, but it can set the `*` mark.
- Claude Code keeps 4 MiB of the output of a program. A longer diff ends early, and the command says so.
