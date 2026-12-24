# Repository check

Run from any target repository:

```sh
node ~/.claude/hooks/lint-code/repository.ts
```

Pass a directory to check another repository:

```sh
node ~/.claude/hooks/lint-code/repository.ts /path/to/repository
```

From this source repository, `just lint-code /path/to/repository` uses the same implementation. The full check includes clean tracked files and untracked files that Git does not ignore, but no untracked files in `node_modules`. It allows repositories in temporary directories. It does not modify files or request model work, so it can also run in CI.

The exit status is 0 only when selected checks pass. Lint errors, spelling findings, missing tools, timeouts, missing plugins, and selection failures return a nonzero status. The session toggle and the `enabled` repo key do not disable an explicit full check. The repo keys for single tools and `CLAUDE_LINT_DISABLE` still apply, so a repository can leave out a linter that it does not use. Only supported extensions get a linter, not every file or language in the repository.

## Changed files only

With `--changed`, the command checks the same files as the stop hook: the changed and untracked files.

```sh
node ~/.claude/hooks/lint-code/repository.ts --changed
```

The correction message of the stop hook names this command, so the model can check its fix before it stops. The command reads nothing from stdin. `command.ts` needs a payload on stdin, and a command guard can block a pipe into `node`. The session toggle and the `enabled` repo key turn this check off, as they do for the hook. A coverage notice goes to stderr and does not change the exit status.
