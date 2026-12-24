# Settings

- **Session:** `/toggle-hook lint-code`, or `AGENT_HOOKS_DISABLE=lint-code` at launch.
- **Repository:** `/toggle-hook --repo lint-code`, or set Git config `agent-hook.lint-code.enabled` to `false`.
- **Tool in a repository:** `/toggle-hook --repo lint-code.<tool>`, or set Git config `agent-hook.lint-code.<tool>` to `false`. The tools are `ruff`, `oxlint`, `shellcheck`, `yamllint`, `ansible-lint`, `tflint`, `rumdl`, `awk`, `doc-refs`, and `typos`. With `ansible-lint` off, Ansible YAML gets the yamllint checks. A value that is not a boolean keeps the tool on.
- **Language:** `CLAUDE_LINT_DISABLE` accepts `py`, `js`, `sh`, `yaml`, `tf`, `md`, `org`, `refs`, `spell`, or `all`, separated by spaces or commas.
- **Removal:** remove the adapter entry from the corresponding agent configuration.
