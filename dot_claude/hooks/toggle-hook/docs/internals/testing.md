# Testing

`test/check.ts` checks the core and both adapters. It needs Node 23.6 or later, which runs a `.ts` file without a flag, and git. Run it from the hook folder:

```sh
node test/check.ts
```

`just hooks-check` runs it with the tests of the other hooks.

## Cases

### Core and git config

- **`core.ts`:**
  - A name flips a hook, `all` flips all hooks, and no argument lists them with their formatters and the scope that turns each off.
  - A value set at launch can use commas and hold names that are not hooks, and the command keeps those names.
  - A guard name or an unknown name changes nothing. A hook that git config turns off stays off without a flag, and the text names `--repo` or `--global`. A tool name flips the tool for the session, also with a space in place of the dot, and the text for a formatter and for `all` says that the format of a commit does not change.
  - `--repo` and `--global` flip one name, and `--repo all` flips the hooks and leaves the formatter keys.
  - `PARTS` holds the same keys as `FORMATTERS` in `format-code/core.ts` and `TOOLS` in `lint-code/core.ts`, and the keys of `CHECKERS` in `type-check-code/core.ts`. The status text names the hooks that are off, with `(repo)` or `(global)` for git config.
  - `globalFile` gives `GIT_CONFIG_GLOBAL`, else `~/.gitconfig`.
- **`command`, with the real git:** in a temporary repository, with `GIT_CONFIG_GLOBAL` set to a temporary file and `GIT_CONFIG_NOSYSTEM=1`, so your own git config stays out.
  - `--repo` writes `false` and then removes the key. `--repo all` turns all hooks off and on.
  - A `false` in the global config gets a `true` in the repository.
  - `--global` writes `false` to the global file, and then removes the key.
  - A `false` in an included file, which stands in for `~/.config/git/config`, gets a `true` in the global file, and the included file stays as it is.
  - With both `~/.gitconfig` and `~/.config/git/config`, `--global` turns on a hook that the second file turns off.
  - A flip works both ways on a key that a file sets twice. A key in an included file of the repository or in the config of a worktree has the scope `(repo)`.
  - `--global` starts from the global values, also when the environment or the repository hides them.
  - A write that fails part way in `--repo all` returns the git config after it. A failed write of an explicit `true`, or another value that still wins, prints `Not changed:`.
  - `--global all` reads past a repository value that is not a boolean.
  - A global write that a repository key overrides says so.
  - `--repo` outside a repository prints `Not changed:`. A value that is not a boolean keeps the name on.

### Adapters

- **The mod:** `hooks/register.ts` with a stub `on` and `$`, whose `$.process.run` runs git in the test repository. It registers the command, shows a value set at launch in the status line, sets the variable and the status line, writes git config for `--repo`, and prints `Not changed:` when the write of the variable is refused. `--repo` does not write the variable, so that refusal does not affect it. Its `prompt.autocomplete` hook completes the first word and the word after a scope flag, keeps the rows of the engine first, and adds no rows for other commands or for a third word.
- **`pi.ts`:** with a stub `pi` and a `ctx.cwd` in the test repository. It sets `process.env` and the status line, writes git config for `--repo`, shows the repository state at session start, and completes `--repo`, `--global`, the hook names, the formatter names after a flag, and `all`. Completion also checks partial hook names after a scope flag, case-insensitive matching, extra spaces, unknown names, and preservation of the scope flag.

## Tests in other hooks

The test of each of the 5 hooks has a case that sets `AGENT_HOOKS_DISABLE` and checks that the hook does nothing, and a case where `agent-hook.<hook>.enabled false` in git config does the same. The test of `block-destructive-commands` also checks global state, repository precedence, invalid values, and the shell wrapper's payload and exit-status preservation. The test of `format-code` also turns off one formatter. The test of `format-staged-files` checks that a commit is still formatted with the variable set, and is not formatted when the repository turns the formatter off.
