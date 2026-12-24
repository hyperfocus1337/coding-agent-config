# Shell: shellcheck

The hook runs `shellcheck -S warning`, which reports errors and warnings. It leaves out the `info` and `style` levels.

For a script file, the options `-x -P SCRIPTDIR` make shellcheck read the files that the script sources, relative to the repository root or to the folder of the script. A variable that a sourced file sets then gives no SC2154. The findings are only about the script itself. A sourced file that shellcheck cannot find, or whose path is in a variable, can still give SC2154: name it with `# shellcheck source=<path>`. A chezmoi template does not get these options.

## Files

| File                        | Condition                                                                                  |
| --------------------------- | ------------------------------------------------------------------------------------------ |
| `.sh`, `.bash`              | Without a shebang, or with a shebang that does not name an unsupported shell               |
| A file without an extension | Its first line is a `sh`, `bash`, `dash`, or `ksh` shebang, also with options such as `-e` |
| `.tmpl`                     | In a chezmoi source, with the `.sh.tmpl` or `.bash.tmpl` ending or a shell shebang         |

The hook does not check a script whose shebang names `zsh`, `fish`, `csh`, `tcsh`, `nu`, `elvish`, `xonsh`, or `pwsh`, whatever its extension. shellcheck has no support for these shells: for a zsh script it reports only SC1071, which no edit of the script can fix. A `# shellcheck shell=bash` line does not change this.

A repository is a chezmoi source when its root has `.chezmoiscripts`, `.chezmoiignore`, or `.chezmoiroot`. Templates in other languages, and `.tmpl` files outside a chezmoi source, are not checked.

## chezmoi templates

shellcheck cannot parse template actions, so the hook replaces each `{{ … }}` with a placeholder word on the same line. shellcheck reads that text on stdin, and the line numbers stay correct. The shebang selects the shell dialect, also when it comes after template actions. Without a shebang, the ending selects it.

It does not report a missing quote around an action, because the placeholder is one word and the value can have spaces.

## Configuration

shellcheck reads the nearest `.shellcheckrc`, from the folder of the file upward. For a template it looks from the repository root, because it gets the text on stdin. The hook has no bundled configuration.

## Turn it off

- **Repository:** `/toggle-hook --repo lint-code.shellcheck`, or set Git config `agent-hook.lint-code.shellcheck` to `false`. This also counts for the full check.
- **Session:** `AGENT_HOOKS_DISABLE=lint-code.shellcheck` at launch.
- **All sessions:** add `sh` to `CLAUDE_LINT_DISABLE`.
