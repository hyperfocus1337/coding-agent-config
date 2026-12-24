# Install

This repository does not install dcg. mise installs it from the `github:Dicklesworthstone/destructive_command_guard` pin in three places, and each one links the binary to `~/.local/bin/dcg`, the path that every hook runs:

| Environment  | Pin                                                                                         | Link made by                                                |
| ------------ | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Host         | `dot_config/mise/config.toml` in the chezmoi dotfiles repository                            | `postinstall` of the pin                                    |
| Devcontainer | `mise.toml` in the coding-agent-sandbox repository, installed by `Dockerfile.tooling`       | `postinstall` of the pin                                    |
| Cloud        | [`templates/bootstrap/tools/mise.toml`](../../../../../templates/bootstrap/tools/mise.toml) | [`claude.sh`](../../../../../templates/bootstrap/claude.sh) |

The hooks run the link by its full path, not through `PATH`, so the guard also runs when the agent starts without `~/.local/bin` on `PATH`. They do not run the mise shim: in a project with an untrusted mise config, the shim exits 1 before dcg starts. `postinstall` runs only when mise installs dcg. When the link is missing, run `mise install -f github:Dicklesworthstone/destructive_command_guard`. The upstream `install.sh` is not used, because it edits each agent's config file in `$HOME`, and the next `just chezmoi` overwrites those edits.

Each hook sets `DCG_NO_SELF_HEAL=1`. dcg resolves the link to the versioned install path. Without the variable, it can rewrite its Claude Code hook to that path, which the next upgrade breaks. Each hook also sets `DCG_FAIL_CLOSED=1`, see [Failure behavior](failures.md).

To upgrade, change the version in the three pins. The monthly `mise-bump` script bumps the host pin. For the cloud pin, run `just cloud-tools-bump`, which copies the host pin and locks it (see [Change the pins](../../../../../scripts/cloud/README.md#change-the-pins)). Then change the tag in the links of [`dot_config/dcg/README.md`](../../../../../dot_config/dcg/README.md).

Codex runs a new hook only after you trust it: open `/hooks` in Codex once after the first apply.
