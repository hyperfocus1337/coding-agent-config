# Implementation of block-commit-attribution

## Why a git hook

Before, the hook was an agent hook that read the shell command before it ran. It had these gaps, which a `commit-msg` hook does not have:

- A message written to a file in an earlier call and passed with `git commit -F <file>` passed.
- The check read the whole command, so it also blocked a command that committed and only mentioned the trailer, for example in a `cat` joined with `&&`.
- Codex did not run it, and Claude Code, pi, and omp each needed an adapter.

`attribution.commit: ""` in `settings.json` stops Claude Code from adding the trailer. It does not stop the model from writing the trailer itself, out of habit.
