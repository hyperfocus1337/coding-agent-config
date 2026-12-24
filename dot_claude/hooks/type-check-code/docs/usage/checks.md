# When type-check-code checks

The hook runs once each time the agent stops:

- **Claude Code and Codex:** on the `Stop` event, as a command hook. A command hook is a program that the agent starts, with the event as JSON on stdin. Claude Code does not run this hook as a mod, see [Why not a mod in Claude Code](../internals/implementation.md#why-not-a-mod-in-claude-code).
- **Pi:** on `agent_before_settle`, after retries and queued work, before final settlement.
- **omp:** on `session_stop`, when the main agent is about to stop.

A stop carries no file path, so the hook asks git which files changed. A checker starts only when git reports a changed or untracked file with one of its extensions. A deleted file does not count. The checker then checks the whole project of that file, not only the changed files, because a type checker needs the whole project.

When files of more than one language changed, the checkers run in parallel, so the hook takes as long as the slowest one. The git diff also holds work from before the session, so an old type error in a project with such a change blocks too. The code marks this limit with a `shortcut:` comment. A TypeScript project with no changed file does not run, see [tsc](../checkers/tsc.md#projects). The same applies to a [Go module](../checkers/go-vet.md#modules).

## Skips

The hook, or one checker, skips these cases with no output:

- A folder that is not in a git work tree.
- A hook or checker that a [setting](settings.md) turns off.
- No changed file of the checker.
- A checker that is not installed.
- A changed file with no `tsconfig.json` in its folder or a parent folder up to the root, for `tsc`. Without one, `tsc` prints its whole help text and exits 1.
- `pyrefly` that exits 1 with `No Python files matched`. Its config then matches no files, which is not a type error.
- A changed `.go` file with no `go.mod` in its folder or a parent folder up to the root, and `go vet` that exits 1 with `no packages to vet`.
- A `git` call that runs past the 50 s limit.

A checker that runs past the 50 s limit of the check is not a silent skip. It gives the notice `Type check coverage incomplete: <key> did not finish within its time limit, so it checked nothing.`, which asks for no correction. For a `tsconfig.json` in a subfolder, the notice reads `tsc on <folder>/tsconfig.json`. In omp, this notice does not arrive, see [Failure behavior](failures.md).
