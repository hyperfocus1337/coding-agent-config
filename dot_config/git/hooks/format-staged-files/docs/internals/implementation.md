# Implementation of format-staged-files

## Why a pre-commit hook

The formatters of `format-code` run after a tool call ends. When one Bash command writes a file and commits it, the commit already holds the unformatted text by the time the formatters run. The formatters then tell the model to amend.

A `pre-commit` hook runs inside `git commit`, after the command wrote the file and before git writes the commit, so the commit gets the formatted file. [Research](research.md) gives how often the amend occurred before this hook.

## The hook command

The value of `command` is in quotes, because git reads a `;` outside quotes as the start of a comment. The command exits 0 when `node` is missing, and `|| true` keeps a failed run from stopping the commit.

## Partly staged files

A `git add` of a file with unstaged changes would also stage those changes and put them in the commit. So the hook commits that file as staged.

[`git-format-staged`](https://github.com/hallettj/git-format-staged), from the [Prettier pre-commit page](https://prettier.io/docs/precommit), formats the staged part instead: it sends the staged blob through the formatter on stdin and merges the change back into the working tree. The formatters of `format-code` read files, not stdin, and agents seldom stage part of a file, so this hook does not do that.

## `git commit <path>`

`git commit <path>` and `git commit --only` build a temporary index for the commit, and write the real index before the `pre-commit` hook runs. The `git add` of the hook changes only the temporary index. Without the `post-commit` run, the commit and the working tree hold the formatted file, but the real index holds the unformatted one, and `git status` shows `MM`. The next `git commit -a` would then commit the unformatted text again.

Git writes the real index before `post-commit`, and runs that hook with `GIT_INDEX_FILE` set to it. The `post-commit` run changes only an entry that still holds the blob from before the format, and only when the record has the process ID of the git that runs it.

A commit that a `commit-msg` hook stopped leaves a stale record, and a later `git commit --no-verify` starts only the `post-commit` run. The process ID keeps that run from unstaging your file. A comparison with the blob in `HEAD` does not work here, because the `pre-commit` hook of the repository can change and restage the same file after this hook. The hook command gives the process ID as `$PPID`, and it is the same for each hook of one `git commit`.

## The guard process

The format run has its own process group, so a signal to the group of git, for example SIGKILL from a job runner, does not reach the formatters. The hook cannot handle SIGKILL. A formatter that runs on could overwrite a later edit.

So the hook starts a small `sh` process, the guard, that waits on a pipe from the hook. When the hook ends in any way, the pipe closes, and the guard stops the group of the format run. After a normal run the hook stops the guard first. The guard has its own process group too, so that the signal does not stop it.

## Limits

- The linters do not run here. `lint-code` and `lint-prose` check whole files, so a linter at `pre-commit` would stop commits because of problems that were in the file before.
