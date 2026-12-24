# Shell: shellcheck

The hook runs `shellcheck -S warning`, which reports errors and warnings. It leaves out the `info` and `style` levels.

## Files

| File                        | Condition                                                                                  |
| --------------------------- | ------------------------------------------------------------------------------------------ |
| `.sh`, `.bash`              | Always                                                                                     |
| A file without an extension | Its first line is a `sh`, `bash`, `dash`, or `ksh` shebang, also with options such as `-e` |
| `.tmpl`                     | In a chezmoi source, with the `.sh.tmpl` or `.bash.tmpl` ending or a shell shebang         |

A repository is a chezmoi source when its root has `.chezmoiscripts`, `.chezmoiignore`, or `.chezmoiroot`. Templates in other languages, and `.tmpl` files outside a chezmoi source, are not checked.

## chezmoi templates

shellcheck cannot parse template actions, so the hook replaces each `{{ … }}` with a placeholder word on the same line. shellcheck reads that text on stdin, and the line numbers stay correct. The shebang selects the shell dialect, also when it is below a template action. Without a shebang, the ending selects it.

It does not report a missing quote around an action, because the placeholder is one word and the value can have spaces.

## Configuration

shellcheck reads the nearest `.shellcheckrc`, from the folder of the file upward. For a template it looks from the repository root, because it gets the text on stdin. The hook has no bundled configuration.

## Turn it off

- **Repository:** `/toggle-hook --repo lint-code.shellcheck`, or set Git config `agent-hook.lint-code.shellcheck` to `false`. This also counts for the full check.
- **Session:** `AGENT_HOOKS_DISABLE=lint-code.shellcheck` at launch.
- **All sessions:** add `sh` to `CLAUDE_LINT_DISABLE`.
