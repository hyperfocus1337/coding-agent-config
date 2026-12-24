# JavaScript and TypeScript: oxlint

The hook runs `oxlint --deny-warnings --no-error-on-unmatched-pattern` on each `.js`, `.jsx`, `.ts`, `.tsx`, `.mjs`, `.cjs`, `.mts`, and `.cts` file. `--deny-warnings` makes a warning fail the check, so a rule with the level `warn` also gives a finding. Without `--no-error-on-unmatched-pattern`, oxlint fails on a file that `ignorePatterns` leaves out, and on a `.min.js` file.

## Configuration

oxlint finds its own configuration: the nearest `.oxlintrc.json`, from the folder of the file upward. The hook has no bundled configuration, so without a project file the default rules of oxlint apply. To leave out a rule, set it to `off`, not to `warn`. The [oxlint documentation](https://oxc.rs/docs/guide/usage/linter/config.html) lists the settings.

[`type-check-code`](../../../type-check-code/README.md) reports type errors.

## Turn it off

- **Repository:** `/toggle-hook --repo lint-code.oxlint`, or set Git config `agent-hook.lint-code.oxlint` to `false`. This also counts for the full check.
- **Session:** `AGENT_HOOKS_DISABLE=lint-code.oxlint` at launch.
- **All sessions:** add `js` to `CLAUDE_LINT_DISABLE`.
