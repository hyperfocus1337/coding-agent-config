# Implementation of block-commit-attribution

## Why a git hook

Before, the hook was an agent hook that read the shell command before it ran. It had these gaps, which a `commit-msg` hook does not have:

- A message written to a file in an earlier call and passed with `git commit -F <file>` passed.
- The check read the whole command, so it also blocked a command that committed and only mentioned the trailer, for example in a `cat` joined with `&&`.
- Codex did not run it, and Claude Code, pi, and omp each needed an adapter.

`attribution.commit: ""` in `settings.json` stops Claude Code from adding the trailer. It does not stop the model from writing the trailer itself, out of habit.

## Why the hook reads the author and the committer

The Stop hook of Claude Code cloud sessions reports a commit whose committer is not `noreply@anthropic.com`, because GitHub shows it as Unverified. It asks for `git commit --amend --no-edit --reset-author` with the identity `Claude <noreply@anthropic.com>`. On 2026-12-29, an agent followed it: it exported `GIT_AUTHOR_*` and `GIT_COMMITTER_*` as Claude, over the identity in the environment settings, and pushed 2 commits to `main` of 2 repositories. The [writing rules](../../../../../../dot_claude/rules/writing.md) now tell the agent to keep the identity, and this check stops it when it does not.

The `~/.gitconfig` of a Claude Code cloud session has the identity `Claude <noreply@anthropic.com>`. So each commit of an agent there is blocked, unless the environment settings on claude.ai set `GIT_AUTHOR_NAME`, `GIT_AUTHOR_EMAIL`, `GIT_COMMITTER_NAME` and `GIT_COMMITTER_EMAIL` to your identity.
