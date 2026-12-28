# ~/.local/bin

Commands that chezmoi puts on `PATH`, on Linux only.

## rm

[`executable_rm`](executable_rm) is a guard in front of `rm`. [dcg](../../dot_config/dcg/README.md) checks only the text of the command that an agent sends, so it cannot see an `rm -rf` inside a script that the command runs. The guard runs at that moment, with the real path.

The guard exists because of one incident. On 2026-12-10 an agent ran a test script of the chezmoi dotfiles repository in the Linux container. The `mktemp` call of the script failed on Linux, the work folder became the repository, and the exit trap deleted the whole repository, `.git` included. dcg allowed the command, because it does not read a script file on disk: see [destructive_command_guard#712](https://github.com/Dicklesworthstone/destructive_command_guard/issues/712). When dcg follows script files, the guard is still necessary for a path that is only wrong at run time.

The guard refuses a recursive delete when an operand is one of these, and deletes nothing:

- `/`, the home directory, `/tmp`, `/var/tmp`, or `$TMPDIR`
- `/Users`, a home directory in it, its `Repositories` directory, or a directory directly below `Repositories`: the sandbox has the repositories at the same path as the host
- a mount point
- the root of a git repository outside the temporary directories

Every other call goes to `/usr/bin/rm` unchanged. To delete a refused directory, run the command with `RM_GUARD=off`.

Limits: the guard sees only an `rm` that is found through `PATH`. It does not see `/bin/rm`, `find -delete`, or a library call such as Python `shutil.rmtree`. It is not deployed on macOS, where `~/.local/bin` is also on the `PATH` of your own shell.

Test: `bash dot_local/bin/test/rm.sh`.
