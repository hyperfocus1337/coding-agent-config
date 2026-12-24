# Testing format-code

[`test/check.ts`](../../test/check.ts) checks the core, each formatter, and each adapter of the hook. Run it from the hook folder:

```sh
node test/check.ts
```

It prints `all pass`, or one `FAIL` line for each failed case and exits 1. `just hooks-check` runs it with the checks of the other hooks.

## What the test needs

- **Node 23.6 or later**, which runs a `.ts` file.
- **git** on `PATH`. Without it, the check prints `SKIP no git on PATH` and exits 0.
- **oxfmt**, **Emacs**, **terraform**, **shfmt**, and **ruff** on `PATH`. A formatter that is missing does nothing, so the check prints `SKIP` for its cases instead of a false pass. The two cases of tofu fmt need **tofu**, and the cases of gofmt need **gofmt**. The cases of terraform fmt, shfmt, ruff, and the adapters need all three of those programs, and the two `omp.ts` cases for the `ast_edit` of a bash call also need oxfmt.

[`test/harness.ts`](../../test/harness.ts) holds the parts that the integration cases share:

- **Fixtures:** a temporary folder under `$HOME`, because the hook skips `/tmp` and `$TMPDIR`. The check deletes the folder at the end.
- **Global git config:** the check sets `GIT_CONFIG_GLOBAL` to an empty file and `GIT_CONFIG_NOSYSTEM`, so a key in your own git config does not change a case.
- **`format-staged-files`:** the check turns this pre-commit hook off with `GIT_CONFIG_*` variables. In an agent session it formats the file before the commit, so the amend hint never comes and the hint cases fail.
- **`AGENT_HOOKS_DISABLE`:** the check removes this variable, so it also runs when `/toggle-hook` turned the hook off in the agent that starts the check.

## Unit cases

`test/check.ts` first imports the unit cases. They need no formatter on `PATH`, and a failed assert stops the run:

- [`test/core.ts`](../../test/core.ts), the core with a stub `Io`: the formatter for each extension, `format-code` and `format-code.<key>` in `AGENT_HOOKS_DISABLE`, the `enabled` key and a formatter key in git config, an Org file with no table, the Markdown-only sweep of oxfmt, `.tftest.hcl` but no plain `.hcl` file for terraform fmt, tofu fmt for `.tofu` and `.tofutest.hcl` with the key `terraform`, and the paths: one oxfmt run for all files, each path once with no dot segments, and the dot segments removed before the scratch-file filter.
- [`test/shfmt.ts`](../../test/shfmt.ts): an `.editorconfig` in a folder above gives no printer flags. No `.editorconfig`, or a folder with that name, gives `-i 2 -ci`.
- [`test/ruff.ts`](../../test/ruff.ts): one run for each file, in its folder, with `--no-cache` and `--force-exclude`.
- [`test/gofmt.ts`](../../test/gofmt.ts): one run for each file, in its folder, and none for a file below `vendor` or `testdata`.
- [`test/sweep.ts`](../../test/sweep.ts), `sweep.ts` with a stub `Io`: the start time rounded down to the second, the 120 s window without a start time, a named file that git does not list, the roots of absolute paths only, an untracked repository and a submodule as roots, and the last commit for a command that commits.

## Process and time cases

The first cases in the body of `test/check.ts` need no formatter. They are not in a unit file, because the imported files run at the same time, and a timed case then waits for the others.

- **`io.ts`:** a character that is split across two chunks of stdout, a `cwd` that is a file, an argument that is too long, and a run that ends at its limit when a child process holds stdout.
- **`sweep.ts`:** a command with a word of 40,000 characters takes less than 1 s.

## Integration cases

These cases run `command.ts` with the real formatters and git.

### oxfmt

[`test/oxfmt.ts`](../../test/oxfmt.ts) runs these cases:

- **The sweep:** the roots that it reaches (a plain subfolder, an embedded repository at depth 1 and 2, a dirty submodule, a worktree, a repository with no `HEAD`, a second repository by absolute path) and what it does not change (`.ts` and `.json` on Bash, ignored Markdown, a symlink back to a root).
- **Named paths:** a named file outside any repository, an ignored file, a relative path, a parent-relative path in a batch, a path that does not exist, and a file in `.prettierignore`.
- **Prose wrap:** a wide table stays padded, and sentence lines stay separate.
- **The amend hint:** after a commit, with a text that names oxfmt, after `git -C <dir> commit`, on `PostToolUseFailure` with that event name, and on the first commit of a repository. No hint without a commit, for an uncommitted file, or when oxfmt changed nothing.
- **A Write or Edit:** `.ts`, `.mts`, `.cts`, `.toml`, and `.jsonc`, a file that no formatter takes, a temp file, a file next to `TMPDIR` with the same name prefix, and a file that does not exist.
- **Config:** a file with no oxfmt config gets the default width of 100. A file below an `.oxfmtrc.json` gets that config.

### Org tables

[`test/org-tables.ts`](../../test/org-tables.ts) runs these cases:

- **A Write or Edit:** the named file, a file that no formatter takes, a path that does not exist, a second pass over an aligned file, no backup files, a file in a temp folder, a `|` line inside a block, a `#+TBLFM` formula, a link at its raw width, a file after a read-only file, and a path with a newline.
- **A Bash call:** a relative and two absolute paths in a command, a file after an absolute `cd` and after two relative ones, a changed file that the command does not name, a command that names no `.org` file, a path that does not exist, and a path that the command only read.
- **The amend hint:** after a commit and after `git -C <dir> commit`, and none for a file that the run left as it was or without a commit.

### terraform fmt, shfmt, gofmt, and ruff format

`test/check.ts` runs these cases:

- **terraform fmt:** a `.tf`, a `.tfvars`, and a `.tftest.hcl` file, a file that no formatter takes, a path that does not exist, a file that does not parse, and a file in a temp folder. On a Bash call: a relative and two absolute paths, a changed file that the command does not name, a path below a file, and a path the command only read. The sweep leaves the git index as it is. The amend hint after a commit and after `git -C <dir> commit`, and none for a file that the run left alone, without a commit, or after a refused commit.
- **tofu fmt:** a `.tofu` and a `.tofutest.hcl` file.
- **shfmt:** a 2-space indent and an indented `case` branch when no `.editorconfig` is above the fixture, the indent of an `.editorconfig` in the repo, a `.bash` path in a command, a file that does not parse, and the amend hint that names shfmt. An `.editorconfig` above `$HOME` changes the first case, so the check prints `SKIP` for it.
- **gofmt:** a `.go` file that a Write names, a changed file that the command does not name, a file below `vendor`, and a file that does not parse.
- **ruff format:** a `.py` file that a Write names, a `.pyi` path in a command, a file that does not parse, a file that the `exclude` list of a `ruff.toml` holds, the amend hint that names ruff format, and no hint when ruff changed nothing.
- **git config:** `agent-hook.format-code.shfmt false` in the repo keeps a shell file as it is and still formats a `.tf` file, a value that is not a boolean keeps shfmt on, and `agent-hook.format-code.enabled no` keeps a `.tf` file as it is.

## Adapter cases

The last cases in `test/check.ts` run the adapters with stubs over the real files, with Terraform fixtures, and TypeScript fixtures for the `ast_edit` of an omp bash call:

- **`pi.ts`:** formats the file of an edit and of a parent-relative edit path, resolves a leading `@` and `~` and leaves the file with the `@` in its name alone, leaves other tools alone, forgets the start time of a call that did not run, appends the amend hint to the result and keeps its `structuredContent`, and leaves a file that changed before the bash call.
- **`omp.ts`:** formats the file of a write and the files of a bash call, resolves a leading `@` only before an absolute path or `~`, formats each file of an edit of more than one file and of an `ast_edit` that `resolve` applied, as a tool and as a bash command, takes a `~` in an `ast_edit` result as a folder name, gives the amend hint when a bash call commits an `ast_edit`, and leaves a file that changed before an `eval` call.
- **`hooks/register.ts`:** formats the file and passes the result, adds the amend hint as context, leaves a file that changed before the Bash call, and passes a deny through.
- **Code mode, `deferred.ts`:** a REPL block call stays unformatted until the `REPL` hook of `command.ts` runs, the block end of an agent formats only the calls of that agent, a turn end formats only the calls of its own agent, the session end formats what is left and removes the folder, and the session start removes only the empty folders older than one day.

The commit-time format is in the [`format-staged-files`](../../../../../dot_config/git/hooks/format-staged-files/docs/internals/testing.md) check.
