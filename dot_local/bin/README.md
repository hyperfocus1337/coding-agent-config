# ~/.local/bin

Commands that chezmoi puts on `PATH`, on Linux only.

## rm

[`executable_rm`](executable_rm) is a guard in front of `rm`. [dcg](../../dot_config/dcg/README.md) checks only the text of the command that an agent sends, so it cannot see an `rm -rf` inside a script that the command runs. On 2026-12-10 a test script did this: its `mktemp` call failed on Linux, the work folder became the repository, and the exit trap deleted the repository. The guard runs at that moment, with the real path.

The guard refuses a recursive delete when an operand is one of these, and deletes nothing:

- `/`, the home directory, `/tmp`, `/var/tmp`, `$TMPDIR`, `/workspaces`, or a directory directly below `/workspaces`
- a mount point
- the root of a git repository outside the temporary directories

Every other call goes to `/usr/bin/rm` unchanged. To delete a refused directory, run the command with `RM_GUARD=off`.

Limits: the guard sees only an `rm` that is found through `PATH`. It does not see `/bin/rm`, `find -delete`, or a library call such as Python `shutil.rmtree`. It is not deployed on macOS, where `~/.local/bin` is also on the `PATH` of your own shell.

Test: `bash dot_local/bin/test/rm.sh`.
