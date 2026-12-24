# Python: ruff

The hook runs `ruff check --quiet --no-cache` on each `.py` file. `--no-cache` keeps a `.ruff_cache` folder out of the repository. The hook reports findings and does not run `--fix`.

## Configuration

ruff finds its own configuration: the nearest `pyproject.toml` with a `[tool.ruff]` table, `ruff.toml`, or `.ruff.toml`, from the folder of the file upward. The hook has no bundled configuration, so without a project file the default rules of ruff apply. The [ruff documentation](https://docs.astral.sh/ruff/configuration/) lists the settings.

## Turn it off

- **Repository:** `/toggle-hook --repo lint-code.ruff`, or set Git config `agent-hook.lint-code.ruff` to `false`. This also counts for the full check.
- **Session:** `AGENT_HOOKS_DISABLE=lint-code.ruff` at launch.
- **All sessions:** add `py` to `CLAUDE_LINT_DISABLE`.
