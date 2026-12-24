# ruff format in format-code

[`formatters/ruff.ts`](../../formatters/ruff.ts) formats the `.py` and `.pyi` files of a call with [ruff format](https://docs.astral.sh/ruff/formatter/). The [README](../../README.md) tells what the hook does for each formatter. This file gives what is different for ruff format.

## Config and excluded files

ruff format was chosen over Black because `lint-code` already uses ruff, so it adds no tool. It reads the same config as `ruff check` (`[tool.ruff]` and `[tool.ruff.format]` in `pyproject.toml` or `ruff.toml`). Its default style is the Black style: a line length of 88 and double quotes.

ruff formats a file that its command names, also when the `exclude` list of the project config holds it. With `--force-exclude`, the list applies. ruff then prints `warning: No Python files found` and exits 0.

ruff format does not sort imports. That is the lint rule `I` of `ruff check --fix`, and the hook does not run it.

## Settings

| Setting                                        | Effect                                                                  |
| ---------------------------------------------- | ----------------------------------------------------------------------- |
| `git config agent-hook.format-code.ruff false` | Turns ruff format off in one repository, across sessions.               |
| `format-code.ruff` in `AGENT_HOOKS_DISABLE`    | Turns ruff format off for the session. `/toggle-hook format-code.ruff`. |
