# How the cloud scripts work

The [setup guide](../README.md) gives the commands for each platform. Both scripts read the same tool versions and skill manifest. The platform determines who supplies the checkout, which files chezmoi applies, and when the installation runs.

## Shared dependencies

[`lib/bootstrap.sh`](../lib/bootstrap.sh) supplies the tool installer, executable links, and checks for both entry points. The [Docker check](../../../scripts/cloud/check.sh) loads this same file. Each caller runs Bash with `set -euo pipefail`.

### Prerequisites

The library puts `~/.local/bin` first on `PATH`. It checks the installed versions of mise and the APM CLI against `MISE_VERSION` and `APM_VERSION`. When a version differs or the command is missing, it uses npm for [mise](research.md#the-npm-package-and-pnpm) and uv for [apm-cli](research.md#the-apm-installer). Update the two version pins in the library. Check that the pinned mise can read the [lockfile format](research.md#lockfile-format).

`install_cloud_tools` checks for missing tools before it runs `mise install`. Both agents require chezmoi and dcg. Codex and Docker use `strict` and stop on an installation failure. Claude Code uses `warn` to keep going when an optional tool fails.

`verify_cloud_tools` checks the missing tool list, Node TypeScript support, dcg, pnpm, oxfmt, and yq. After APM runs, `verify_apm_skills` checks the failure marker and looks for a `SKILL.md` for each Git dependency through `~/.agents/skills`.

### CLI tools install with mise in locked mode

Both scripts set `MISE_LOCKED=true` and `MISE_USE_VERSIONS_HOST=false`. For release binaries, mise reads the download URL and checksum from [`mise.lock`](../tools/mise.lock). This avoids the release lookups that the [Claude Code proxy blocks](research.md#network). A missing platform entry fails the install. See [Change the pins](../../../scripts/cloud/README.md#change-the-pins) to update the shared versions.

Three backends also need package data.

- **`npm:` tools.** `mise.lock` pins them by version, and the files in `.mise/locks/` pin their dependencies with integrity hashes. aube, the package manager built into mise, fetches them from the npm registry. Do not set `MISE_NPM_PACKAGE_MANAGER=pnpm`: mise then does not install them.
- **`pypi:` tools** (yamllint, ansible-lint, httpie, and csvkit). `.mise/locks/` holds a `uv.lock` for each, and uv fetches the packages from PyPI. The Claude Code image had an older uv, so `mise.toml` pins uv too, and mise installs it before the `pypi:` tools.
- **The `conda:` tool** (moreutils). `mise.lock` holds the URL and checksum of the package and of each dependency, and mise downloads them from `conda.anaconda.org`.

mise installs a `pypi:` tool only when `python` is on `PATH`. On images with only `python3`, the shared installer links it to `~/.local/bin/python`. See [mise](research.md#mise) for the limits of each backend.

### Tools get a symlink in `~/.local/bin`

Both scripts use `mise bin-paths` to link executables into `~/.local/bin`. Hooks can then find the tools from a project that has no mise configuration. The [destructive command guard](../../../dot_claude/hooks/block-destructive-commands/README.md) calls `~/.local/bin/dcg` directly.

Claude Code reads the path from `CLAUDE_ENV_FILE` before each Bash call. Codex Cloud already includes the directory on `PATH`. Both scripts update links into the mise installation directory and skip other existing files and links.

### One global manifest holds the skills

[`scripts/extensions/apm/install.sh`](../../../scripts/extensions/apm/install.sh) copies [`apm.yml`](../../../apm.yml) to `~/.apm/apm.yml`. It runs `apm install -g --update --force` to resolve the current upstream skills. A second global manifest can remove skills from the first one. See the [APM observations](research.md#apm) and the [install reference](https://microsoft.github.io/apm/reference/cli/install/).

APM installs the skills in `~/.claude/skills`. The [relative symlink](../../../dot_agents/symlink_skills) at `~/.agents/skills` lets Codex discover the same files. The manifest contains skills only. The Claude Code configuration handles Context7 separately.

## Codex Cloud

The environment runs [`codex.sh`](../codex.sh) from its checkout during setup or refresh. The script locates the repository relative to its own path. The environment selects the revision.

1. The script calls the shared tool installer and checks the tools before it installs the APM CLI.
2. It runs `chezmoi apply` with explicit targets and `--exclude scripts`. A conflict stops the apply. The targets include the shared rules, commands, skills and hooks, the [Codex adapter](../../../docs/agents/codex.md), and the dcg and Vale configuration.
3. It calls the APM installer directly on each run because the apply skips chezmoi scripts. It checks the skills, generated instructions, command adapter, and hook groups.

Codex uses the environment's `~/.codex/config.toml` and the existing `agent-hook.*` settings in Git. The destructive command guard defaults to on. Codex must trust a hook before it runs.

Publication captures the prepared files. New tasks can restore that snapshot without running the installer again. [Test the published version](testing.md#check-a-published-snapshot) in a new task to check discovery of skills and hooks.

## Claude Code

The [`claude.sh`](../claude.sh) entry point runs from a repository hook or an environment setup script.

### The hook

The `install-bootstrap` skill merges its [`assets/settings.json`](../../../dot_claude/skills/install-bootstrap/assets/settings.json) into the `.claude/settings.json` of a repository. The hook in that file is:

```json
{
  "hooks": {
    "SessionStart": [
      {
        "matcher": "startup",
        "hooks": [
          {
            "type": "command",
            "command": "curl -fsSL https://raw.githubusercontent.com/hyperfocus1337/coding-agent-config/main/templates/bootstrap/claude.sh | bash"
          }
        ]
      }
    ]
  }
}
```

The piped script uses only Bash and Git until it has the checkout. It then runs the copy in the clone, which can load [`lib/bootstrap.sh`](../lib/bootstrap.sh). This keeps the entry point, installer, and lock files on the same revision.

Older hooks still request [`templates/web/bootstrap.sh`](../../web/bootstrap.sh). That file forwards to `claude.sh`. The [settings merge](../../../dot_claude/skills/install-bootstrap/scripts/merge.jq) upgrades the original hook in place and removes the old copy when both URLs are present. Keep the compatibility file while external repositories use the original URL.

The `minimal` profile of the skill also merges the deny list and the `disable*` keys of [`settings-minimal.json`](../../../dot_claude/settings-minimal.json) into the repository. Locally the `claude` shell function adds these keys with `--settings`. A cloud session has no such function, and the hook cannot add the keys itself: Claude Code builds the permission rules before `SessionStart` runs.

### Steps of the script

1. Check the [cloud flag](#guard) and [refresh the clone](#clone-and-second-run).
2. Load the shared installer, link the tools, install the APM CLI, and save the path in `CLAUDE_ENV_FILE` if available.
3. Set the [guard toggle](#the-destructive-command-guard-is-off) and apply the [configuration](#config). The apply can run [APM](#apm). Restore the Context7 registration if necessary.
4. Check the skills and tools and report [warnings](#warnings-and-exit-status).

### Guard

Claude Code sets `CLAUDE_CODE_REMOTE=true` in cloud environments. The script exits immediately anywhere else, so the hook changes nothing for a person who opens a bootstrapped repository locally, where the config already exists.

### Warnings and exit status

Missing required tools and a failed apply stop the script. Failures in optional tool installation, the APM CLI or skills, and Context7 registration produce warnings.

The script prints each warning as a `WARN:` line on stdout and counts it. The exit status after a warning depends on the caller:

| Caller                             | `BOOTSTRAP_STRICT` | Exit status after a warning | Reason                                                                                                                         |
| ---------------------------------- | ------------------ | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| The `SessionStart` hook            | Not set            | 0                           | Claude Code gives the stdout of the hook to the agent only when the hook exits 0. A nonzero status can hide the `WARN:` lines. |
| The setup script of an environment | `1`                | 1, after the last step      | Nothing reads the output of a setup script. Only a failed status makes the session report the warning.                         |

The warning counter starts after the script runs the copy in the clone. See [Session startup and language servers](research.md#session-startup-and-language-servers) for the behavior of the two callers.

### Clone and second run

The script clones this repository to `~/coding-agent-config` with depth 1. When the clone exists, it runs a fetch and a hard reset to `origin/main`. That pair gives the same result on each run and survives any divergence in the throwaway clone, where a plain pull could stall on a non-fast-forward.

`raw.githubusercontent.com` can serve a copy of `claude.sh` that is up to 5 minutes old. So the script then runs the copy in the clone, which matches the `mise.toml` and the lock files of the clone. It sets `BOOTSTRAP_REEXEC=1` for that run, and the copy skips the clone step when the variable is set.

### Config

`chezmoi apply` writes the whole `~/.claude` (commands, skills, rules, hooks, `CLAUDE.md`), plus `~/.config`, `~/.agents`, `~/.codex`, `~/.omp`, and `~/.pi`. Its scripts also register the context7 MCP server and run the APM install, see [APM](#apm).

The statusline is left out: `settings.json` gets no `statusLine` block and `~/.config/ccstatusline` is not written, because chezmoi gates both on `CLAUDE_CODE_REMOTE`. The script also skips the user-scope Claude plugins and the playwright browsers, which [`scripts/extensions/install.sh`](../../../scripts/extensions/install.sh) installs.

#### The destructive command guard is off

Before the apply, the script writes `agent-hook.block-destructive-commands.enabled false` to `~/.gitconfig`, or to the file that `GIT_CONFIG_GLOBAL` names. That is the global scope of [`/toggle-hook`](../../../dot_claude/hooks/toggle-hook/README.md#how-it-works). Each adapter of [`block-destructive-commands`](../../../dot_claude/hooks/block-destructive-commands/README.md#toggle) reads the key on each call, so the guard is off for Claude Code, Codex, pi, and omp. The write comes before the apply, so the guard is never installed without the key.

The script writes the key at each session start. So `/toggle-hook --global block-destructive-commands` in a session turns the guard on only until the next session starts. A key in the `.git/config` of a repository wins over this key. dcg stays a required tool, because the guard fails closed: with the guard on and no dcg, the hook blocks each command.

With this setting, dcg skips commands from all agents in the Claude Code environment. The agent can run `git reset --hard`, `git push --force`, and `rm -rf`. It can run `git commit --no-verify`, which skips the git guards `block-secret-commits` and `block-commit-attribution`. It can also write the `agent-hook.*` keys that turn off the other hooks.

#### The context7 MCP server

`chezmoi apply` registers the one user-scoped MCP server, context7, with a `headersHelper`, `~/.config/context7/headers`. Locally the helper reads the key from the `.env` of this repository. A cloud session clones the repository without `.env`, so there the helper takes `CONTEXT7_API_KEY` from the environment. The helper reads the variable at each connect, not at install time.

chezmoi runs the context7 script only when the script changes. A run from the setup script of an environment happens before Claude Code starts, and the entry can be gone when the hook runs the bootstrap again. So the script registers the server again when `claude mcp get context7` does not find it.

### APM

`chezmoi apply` runs the chezmoi script `run_onchange_after_90-apm`, which runs [`scripts/extensions/apm/install.sh`](../../../scripts/extensions/apm/install.sh). That script installs the skill bundles of the root [`apm.yml`](../../../apm.yml) with `apm install -g` (see the [apm install reference](https://microsoft.github.io/apm/reference/cli/install/)).

chezmoi runs the `90-apm` script again only when the manifest changes, so a second bootstrap run in the same container skips the install.

chezmoi registers context7 before the APM step. An APM entry for the same server would stop the installation.

#### No language server

The manifest has no `lsp:` block, and the bootstrap installs no language server plugin. Claude Code starts no plugin language server in a cloud session, see [Claude Code](research.md#claude-code). The session has no LSP tool, and the agent uses `rg`, `ast-grep`, `pyright`, and `tsc`.

Until 2026-12-12, a cloud session added an `lsp:` block for pyright to the global manifest, and apm wrote it as the plugin `~/.claude/skills/apm-lsp`. Claude Code loaded that plugin and started no server, so the block is gone.

#### A marker file reports a failed install

A failed APM install can leave the skills of an earlier install, and the `90-apm` script exits 0 and does not run again until the manifest changes. So the skills alone do not prove that the last install worked. `scripts/extensions/apm/install.sh` creates `~/.apm/install-failed` before `apm install` and deletes it after an install without an error. The shared check fails while the marker exists. Claude Code reports a warning and Codex stops setup.

### Setup script

The setup script of an environment runs before Claude Code starts, so Claude Code finds the user settings and the plugins that the bootstrap installed when it reads its settings and scans for plugins. The [README](../README.md#run-the-bootstrap-before-claude-code-starts) has the script. Its details:

- It sets `CLAUDE_CODE_REMOTE=true`, which the guard of the bootstrap needs.
- It exits with the status of the bootstrap. `BOOTSTRAP_STRICT=1` makes the bootstrap exit 1 when it printed a warning, see [Warnings and exit status](#warnings-and-exit-status).
- A session whose setup script failed still starts. Claude Code tells the agent that the script failed, and saves the end of its output in `~/.claude/environment-manager/setup-script-failed`.
- It cannot read the variables of the environment. That is fine, because the context7 helper reads `CONTEXT7_API_KEY` at each connect.
