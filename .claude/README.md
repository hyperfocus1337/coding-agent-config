# Project agent config

## Path-scoped rules

A rule with `paths:` frontmatter loads only after the agent opens a matching file with a file tool, for example Read. A Bash command such as `mv`, `sed`, or a heredoc on a matching path does not load the rule.

`rules/apply.md` used to have `paths:` for `dot_claude/**`, `dot_config/**`, and `dot_pi/**`. In one session, the agent created and moved command files under `dot_claude/` with Bash and one Write of a new file. The rule did not load, so the agent did not run `just chezmoi`.

Use `paths:` only for a rule that is safe to miss. Leave out `paths:` for a rule that must always apply, such as `apply.md`.

## Stop hook

`settings.json` runs `scripts/check/hooks/check-changed-hooks.sh` when the agent ends a turn. The script runs the tests of the hook folders with uncommitted changes, so a broken hook test reaches the agent in the same session. It runs the tests in parallel, so it takes as long as the slowest one, from 0.2 to 17 s. It runs nothing when the hook code is the same as at the last pass, or when only Markdown changed. `just hooks-check` stays the full check, with tsc and `claude plugin validate`.
