# How the cloud scripts work

The [setup guide](../README.md) contains the commands to paste into each platform. See the [environment guide](environment.md) for what each session contains.

## Shared dependencies

Both entry points and the [Docker check](../../../scripts/cloud/check.sh) source [`lib/bootstrap.sh`](../lib/bootstrap.sh) under Bash with `set -euo pipefail`. The library puts `~/.local/bin` first on `PATH`.

### Prerequisites

The library checks installed versions against `MISE_VERSION` and `APM_VERSION`. If a command is missing or its version differs, the installer uses npm for [mise](research.md#the-npm-package-and-pnpm) and uv for [apm-cli](research.md#the-apm-installer). Update both pins in the library. Check that the selected mise version reads the [lockfile format](research.md#lockfile-format).

### CLI tools install with mise in locked mode

`install_cloud_tools` runs `mise install` only when tools are missing. Codex and Docker use `strict` and stop on failure. Claude Code uses `warn` to continue after an optional tool fails. Both scripts require chezmoi and dcg.

`MISE_LOCKED=true` and `MISE_USE_VERSIONS_HOST=false` let mise read release URLs and checksums from [`mise.lock`](../tools/mise.lock) without the [release lookups blocked by Claude Code](research.md#network). A missing platform entry fails the install. Follow [Change the pins](../../../scripts/cloud/README.md#change-the-pins) when editing [`mise.toml`](../tools/mise.toml).

| Backend  | Dependency resolution                                                                                                                    |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `npm:`   | The built-in aube installer reads integrity hashes from [`.mise/locks/`](../tools/.mise/locks/). Switching to pnpm breaks these locks.   |
| `pypi:`  | The pinned uv reads each tool's `uv.lock`. If the image only provides `python3`, the library links it to `~/.local/bin/python` for mise. |
| `conda:` | The lockfile includes download URLs and checksums for moreutils and its dependencies on `conda.anaconda.org`.                            |

### Tools get a symlink in `~/.local/bin`

The library uses `mise bin-paths` to find executables. It refreshes links into the mise installation directory and preserves other files and links. Hooks can find tools even when the project has no mise configuration. The [destructive command guard](../../../dot_claude/hooks/block-destructive-commands/README.md) calls `~/.local/bin/dcg` directly.

Claude Code reads the path from `CLAUDE_ENV_FILE` before each Bash call. Codex Cloud already includes the directory on `PATH`. The shared `verify_cloud_tools` check looks for missing tools and tests Node TypeScript support, dcg, pnpm, oxfmt, and yq.

### A git that runs the hooks

The [git hooks](../../../dot_config/git/README.md) need a git with config-based hooks. The Claude Code image had git 2.43.0 on 2026-12-29, which ignores them and shows no error. So the manifest pins `conda:git`, and `verify_cloud_tools` runs a probe hook with the git on `PATH`.

This git has its own system config in its install folder and its own CA certificates. `configure_git` includes `/etc/gitconfig` in that system config, for the LFS filters of the image. It also sets `http.sslCAInfo` to the CA bundle of the system, which has the certificate of a cloud proxy.

In Claude Code cloud sessions, `replace_system_git` also links `/usr/bin/git` to this git, so a command that uses the full path gets the hooks too. `dpkg-divert` keeps the git of the image as `/usr/bin/git.distrib`. Limit: the new git is in `/root`, which only root can open, so another user gets `Permission denied` from `/usr/bin/git`. That user can run `/usr/bin/git.distrib`, without the hooks.

mise puts a wrapper script in front of each binary of a conda package. The script puts the `bin` folder of the package first on `PATH`, so a hook, an alias, or `git rebase --exec` would get its perl and openssl. It also breaks `/usr/bin/git-upload-pack`, a link to `git` that needs its own name. So `configure_git` replaces the wrapper of git with a link to the binary. A `postinstall` in the manifest would need `mise trust` before each command that reads the file.

The manifest also pins betterleaks, which `block-secret-commits` needs. Without it, the hook finds no secret in text and [blocks each new binary file](../../../dot_config/git/hooks/block-secret-commits/docs/usage/failures.md), such as a photo.

### One global manifest holds the skills

[`scripts/extensions/apm/install.sh`](../../../scripts/extensions/apm/install.sh) copies [`apm.yml`](../../../apm.yml) to `~/.apm/apm.yml` and runs `apm install -g --update --force`. A second global manifest can [remove skills installed by the first](research.md#the-global-manifest-is-the-whole-install). The [relative symlink](../../../dot_agents/symlink_skills) at `~/.agents/skills` points to `~/.claude/skills`.

The installer creates `~/.apm/install-failed` before calling APM and removes it on success. A failed install can leave old files in place. The shared `verify_apm_skills` check fails if the marker exists or a Git dependency lacks a nonempty `SKILL.md`. See [troubleshooting](testing.md#troubleshooting) for recovery.

## Codex Cloud

During setup or refresh, the environment runs [`codex.sh`](../codex.sh) from the selected revision. The script locates the checkout relative to its own path.

1. Install and verify the tools, then install the APM CLI.
2. Run `chezmoi apply` with explicit targets and `--exclude scripts`. A conflict stops the apply. See [the Codex adapter](../../../docs/agents/codex.md) for how Codex reads the shared files.
3. Run the APM installer directly because the apply skips chezmoi scripts. Verify the skills, generated instructions, and command adapter. The [Codex check](../lib/verify-codex.sh) compares the installed hooks to the JSON generated by [`modify_hooks.json`](../../../dot_codex/modify_hooks.json) and checks that the main hook groups have commands.

Publication captures the prepared files. New tasks can [restore the snapshot](testing.md#check-a-published-snapshot) without rerunning the installer.

## Claude Code

### The hook

The [`install-bootstrap` skill](../../../dot_claude/skills/install-bootstrap/SKILL.md) merges [the startup hook and attribution settings](../../../dot_claude/skills/install-bootstrap/assets/settings.json) into the project's `.claude/settings.json`. It matches hooks by value, so rerunning the skill with the same hook preserves existing hooks without adding a duplicate.

The `minimal` profile also merges the deny list and `disable*` settings from [`settings-minimal.json`](../../../dot_claude/settings-minimal.json). Claude Code builds permissions before `SessionStart`, so those settings must already be in the project.

### Clone and second run

The hook exits before downloading anything unless `CLAUDE_CODE_REMOTE=true`. It downloads [`claude.sh`](../claude.sh) from GitHub and checks that curl succeeded and returned a nonempty script before invoking Bash. Rerunning `install-bootstrap` replaces the stock `curl | bash` command for this URL in existing repositories.

The script checks the cloud flag again. It clones `main` with depth 1 into `~/coding-agent-config` on the first run. On later runs it rejects symlinked checkouts and verifies the configured origin against the repository’s HTTPS clone URL before fetching `main` and running `git reset --hard origin/main`.

The [raw URL can lag behind main](research.md#network) by up to five minutes. The script runs the copy in the clone with `BOOTSTRAP_REEXEC=1` to skip a second fetch and keep the entry point, library, and locks on the same revision.

### Config

After installing tools and the APM CLI, the script saves the path in `CLAUDE_ENV_FILE` when available. It sets the guard toggle before running `chezmoi apply` with the full source tree.

chezmoi writes `~/.claude`, `~/.config`, `~/.agents`, `~/.codex`, `~/.omp`, and `~/.pi`. With `CLAUDE_CODE_REMOTE=true`, it omits both the `statusLine` setting and `~/.config/ccstatusline`.

#### The destructive command guard is off

The script sets `agent-hook.block-destructive-commands.enabled` to `false` in `~/.gitconfig` or the file named by `GIT_CONFIG_GLOBAL`. The [guard adapters](../../../dot_claude/hooks/block-destructive-commands/docs/usage/settings.md#toggle) for Claude Code, Codex, pi, and omp read the key on each call. A repository setting overrides the global value.

The guard can no longer prevent a command from changing other hook settings or skipping Git hooks with `git commit --no-verify`. See [hooks and permissions](environment.md#hooks-and-permissions) to turn it back on. The guard blocks every command when enabled without dcg, so dcg remains required.

#### The Context7 MCP server

chezmoi registers Context7 before APM runs. The `headersHelper` at `~/.config/context7/headers` reads `CONTEXT7_API_KEY` at connection time. This works even when the setup script cannot read environment variables.

chezmoi runs the registration script only when it changes. If the registration disappears between environment setup and session start, `claude.sh` detects it with `claude mcp get context7` and reruns the script.

### APM

The chezmoi script `run_onchange_after_90-apm` calls the [shared skills installer](#one-global-manifest-holds-the-skills). A second apply skips installation if the manifest has not changed, even after a failure. The bootstrap still checks skills and tools on every run.

The manifest contains skills only. Registering Context7 again in APM [stopped installation](research.md#apm-stops-at-an-mcp-server-that-exists). The [language server tests](research.md#session-startup-and-language-servers) explain why the manifest has no `lsp:` block.

### Setup script

The optional [setup script](../README.md#run-the-bootstrap-before-claude-code-starts) runs before Claude Code reads settings and scans for plugins. It sets the cloud flag and `BOOTSTRAP_STRICT=1`, skips images without the Claude CLI, and returns the bootstrap's exit status.

### Warnings and exit status

A missing required tool or a failed apply stops the script. Optional tool failures, APM issues, and failed Context7 registration can produce `WARN:` lines. The script counts warnings after it switches to the cloned copy.

| Caller                                 | Exit status after warnings only | Effect                                                                                             |
| -------------------------------------- | ------------------------------- | -------------------------------------------------------------------------------------------------- |
| `SessionStart` hook                    | 0                               | Claude Code passes stdout to the agent only on success.                                            |
| Setup script with `BOOTSTRAP_STRICT=1` | 1 after the final check         | Claude Code reports the failure and [saves the end of the log](testing.md#check-the-setup-script). |
