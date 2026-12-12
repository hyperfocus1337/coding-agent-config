# Implementation notes

How [`bootstrap.sh`](../bootstrap.sh) installs the config in a cloud session, and the reason for each step. [README.md](../README.md) describes what the pack does for you, and this file is for a person who changes the script.

The steps look unusual because a cloud session is not a normal shell. [research.md](research.md) gives the observed failure behind each reason, and [testing.md](testing.md) gives the checks.

## The hook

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
            "command": "curl -fsSL https://raw.githubusercontent.com/hyperfocus1337/coding-agent-config/main/templates/web/bootstrap.sh | bash"
          }
        ]
      }
    ]
  }
}
```

Three rules follow from this hook:

- **The script is self-contained.** The hook pipes one file to bash, so the script installs its own prerequisites and clones this repository itself. It is hosted in this public repository only, so every bootstrapped repository runs the latest version.
- **Do not move or rename `bootstrap.sh`.** Its path is part of the hook URL in every repository already bootstrapped, and `raw.githubusercontent.com` does not redirect.
- **Do not change the hook object.** The merge matches it by value, so a changed object adds a second hook next to the old one. Put the change in `bootstrap.sh` instead.

The `minimal` profile of the skill also merges the deny list and the `disable*` keys of [`settings-minimal.json`](../../../dot_claude/settings-minimal.json) into the repository. Locally the `claude` shell function adds these keys with `--settings`. A cloud session has no such function, and the hook cannot add the keys itself: Claude Code builds the permission rules before `SessionStart` runs.

## Steps of the script

| Step | What the script does                                                                                                                              | Section                                               |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| 1    | Exits unless `CLAUDE_CODE_REMOTE=true`.                                                                                                           | [Guard](#guard)                                       |
| 2    | Installs mise and apm when they are missing.                                                                                                      | [Prerequisites](#prerequisites)                       |
| 3    | Clones this repository to `~/coding-agent-config`, or updates the clone, then runs the copy in the clone.                                         | [Clone and second run](#clone-and-second-run)         |
| 4    | Installs the CLI tools of [`mise.toml`](../tools/mise.toml) and links them into `~/.local/bin`.                                                   | [CLI tools](#cli-tools)                               |
| 5    | Turns off `block-destructive-commands`. Then runs `chezmoi apply`, which also runs the APM install, and registers context7 again when it is gone. | [Config](#config) and [APM](#apm)                     |
| 6    | Reports the result of the APM install and the missing tools, then sets the exit status from the warnings.                                         | [Warnings and exit status](#warnings-and-exit-status) |

A cloud session can restart, and the platform reuses a built container for later sessions. So each step skips work that is done: a `command -v` guard covers each prerequisite, the clone gets a fetch and a hard reset, and `mise install` and `chezmoi apply` skip what is in place. A second run is cheap and safe.

## Guard

Claude Code sets `CLAUDE_CODE_REMOTE=true` in cloud environments. The script exits immediately anywhere else, so the hook changes nothing for a person who opens a bootstrapped repository locally, where the config already exists.

## Warnings and exit status

The script runs under `set -euo pipefail`, so a failed step stops it before the agent works without required tools. Three kinds of steps are the exceptions: the apm install, the APM step of `chezmoi apply`, and the installs of the hook tools. They warn and continue, so the portable config still lands when they fail.

The script prints each warning as a `WARN:` line on stdout and counts it. The exit status after a warning depends on the caller:

| Caller                             | `BOOTSTRAP_STRICT` | Exit status after a warning | Reason                                                                                                                         |
| ---------------------------------- | ------------------ | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| The `SessionStart` hook            | Not set            | 0                           | Claude Code gives the stdout of the hook to the agent only when the hook exits 0. A nonzero status can hide the `WARN:` lines. |
| The setup script of an environment | `1`                | 1, after the last step      | Nothing reads the output of a setup script. Only a failed status makes the session report the warning.                         |

The count starts again when the script runs the copy in the clone, so a warning before that point is not counted. The only such warning is a failed install of the apm CLI, and the check for `apm` in step 6 reports that failure too. For the two failures behind these rules, see [Claude Code](research.md#claude-code).

## Prerequisites

mise installs the CLI tools in [`mise.toml`](../tools/mise.toml), and apm installs the APM dependencies. Both installers put their binaries in `~/.local/bin`, so the script puts that folder on `PATH` for the rest of its run.

| Tool | Install command              | Reason                                                                                                                                                                                                                                                  |
| ---- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| mise | `npm install -g mise@latest` | The proxy allows the npm registry, and not the host of the `mise.run` installer. npm, not pnpm, because pnpm gets no binary, see [The npm package and pnpm](research.md#the-npm-package-and-pnpm). `latest` reads the lockfile format of the host mise. |
| apm  | `uv tool install apm-cli`    | The official installer downloads from a GitHub repository that the session cannot reach, see [The apm installer](research.md#the-apm-installer). A failed install only warns.                                                                           |

## Clone and second run

The script clones this repository to `~/coding-agent-config` with depth 1. When the clone exists, it runs a fetch and a hard reset to `origin/main`. That pair gives the same result on each run and survives any divergence in the throwaway clone, where a plain pull could stall on a non-fast-forward.

`raw.githubusercontent.com` can serve a copy of `bootstrap.sh` that is up to 5 minutes old. So the script then runs the copy in the clone, which matches the `mise.toml` and the lock files of the clone. It sets `BOOTSTRAP_REEXEC=1` for that run, and the copy skips the clone step when the variable is set.

## CLI tools

`mise install` installs the tools in [`mise.toml`](../tools/mise.toml) from the URLs and checksums in [`mise.lock`](../tools/mise.lock). chezmoi and dcg are required: `mise which` stops the script when either one is missing. The other tools are optional. A failed install warns, and the last line before "Bootstrap complete" names each missing tool, with the list from `mise ls --missing`.

To change the version of a tool, see [Change the pins](../../../scripts/cloud/README.md#change-the-pins).

### CLI tools install with mise in locked mode

In a cloud session, mise cannot look up a release: the proxy refuses the versions host and the GitHub API, see [Network](research.md#network). So the script runs `mise install` with `MISE_LOCKED=true` and `MISE_USE_VERSIONS_HOST=false`. Locked mode takes each download URL and sha256 checksum from `mise.lock`, so mise makes no API request and no request to the versions host. A tool with no lockfile entry for the platform fails the install.

Three kinds of tools do not come from a release URL:

- **`npm:` tools.** `mise.lock` pins them by version, and the files in `.mise/locks/` pin their dependencies with integrity hashes. aube, the package manager built into mise, fetches them from the npm registry. Do not set `MISE_NPM_PACKAGE_MANAGER=pnpm`: mise then does not install them.
- **`pypi:` tools** (yamllint, ansible-lint, httpie, and csvkit). `.mise/locks/` holds a `uv.lock` for each, and uv fetches the packages from PyPI. The uv of the cloud image is too old for those locks, so `mise.toml` pins uv too, and mise installs it before the `pypi:` tools.
- **The `conda:` tool** (moreutils). `mise.lock` holds the URL and checksum of the package and of each dependency, and mise downloads them from `conda.anaconda.org`.

mise installs a `pypi:` tool only when `python` is on `PATH`. The cloud image has `python`. For an image with only `python3`, the script links `python3` to `~/.local/bin/python` first. See [mise](research.md#mise) for the limits of each backend.

### An old mise cannot read a newer lockfile

When `mise install` fails, the script installs the latest mise and runs the install once more. A reused container can hold a mise that is too old to read `mise.lock`, and the `command -v mise` guard does not catch that, because a mise is present. See [Lockfile format](research.md#lockfile-format).

### Tools get a symlink in `~/.local/bin`

The script links each tool binary into `~/.local/bin`. A mise shim would not work there, because the repository of the session has no mise config that selects these tools. Three details follow:

- The script writes the folder to `CLAUDE_ENV_FILE`. Claude Code runs that file before each Bash command, so the session's Bash calls find the tools after the hook exits.
- Every agent hook runs dcg from `~/.local/bin/dcg`, see the [`block-destructive-commands` README](../../../dot_claude/hooks/block-destructive-commands/README.md).
- The uv that `mise.toml` pins replaces the uv of the image there. Of the moreutils package, only the moreutils programs get a symlink, not the perl that the package brings for `ts`.

## Config

`chezmoi apply` writes the whole `~/.claude` (commands, skills, rules, hooks, `CLAUDE.md`), plus `~/.config`, `~/.agents`, `~/.codex`, `~/.omp`, and `~/.pi`. Its scripts also register the context7 MCP server and run the APM install, see [APM](#apm).

The statusline is left out: `settings.json` gets no `statusLine` block and `~/.config/ccstatusline` is not written, because chezmoi gates both on `CLAUDE_CODE_REMOTE`. The script also skips the user-scope Claude plugins and the playwright browsers, which [`scripts/extensions/install.sh`](../../../scripts/extensions/install.sh) installs.

### The destructive command guard is off

Before the apply, the script writes `agent-hook.block-destructive-commands.enabled false` to `~/.gitconfig`, or to the file that `GIT_CONFIG_GLOBAL` names. That is the global scope of [`/toggle-hook`](../../../dot_claude/hooks/toggle-hook/README.md#how-it-works). Each adapter of [`block-destructive-commands`](../../../dot_claude/hooks/block-destructive-commands/README.md#toggle) reads the key on each call, so the guard is off for Claude Code, Codex, pi, and omp. The write comes before the apply, so the guard is never installed without the key.

The script writes the key at each session start. So `/toggle-hook --global block-destructive-commands` in a session turns the guard on only until the next session starts. A key in the `.git/config` of a repository wins over this key. dcg stays a required tool, because the guard fails closed: with the guard on and no dcg, the hook blocks each command.

**Cost:** dcg checks no command in a cloud session. The agent can run `git reset --hard`, `git push --force`, and `rm -rf`. It can run `git commit --no-verify`, which skips the git guards `block-secret-commits` and `block-commit-attribution`. It can also write the `agent-hook.*` keys that turn off the other hooks.

### The context7 MCP server

`chezmoi apply` registers the one user-scoped MCP server, context7, with a `headersHelper`, `~/.config/context7/headers`. Locally the helper reads the key from the `.env` of this repository. A cloud session clones the repository without `.env`, so there the helper takes `CONTEXT7_API_KEY` from the environment. The helper reads the variable at each connect, not at install time.

chezmoi runs the context7 script only when the script changes. A run from the setup script of an environment happens before Claude Code starts, and the entry can be gone when the hook runs the bootstrap again. So the script registers the server again when `claude mcp get context7` does not find it.

## APM

The script has no APM install of its own. `chezmoi apply` runs the chezmoi script `run_onchange_after_90-apm`, which runs [`scripts/extensions/apm/install.sh`](../../../scripts/extensions/apm/install.sh). That script installs the skill bundles of the root [`apm.yml`](../../../apm.yml) with `apm install -g` (see the [apm install reference](https://microsoft.github.io/apm/reference/cli/install/)).

### One global manifest holds the skills

`apm install -g` reads only the global manifest `~/.apm/apm.yml`, and removes what is not in it, see [apm](research.md#apm). So the global manifest has one writer, [`scripts/extensions/apm/install.sh`](../../../scripts/extensions/apm/install.sh). It copies the root manifest to `~/.apm/apm.yml` and installs once, without `--refresh`, which is not valid with `--global`.

chezmoi runs the `90-apm` script again only when the manifest changes, so a second bootstrap run in the same container skips the install.

The manifest has no `mcp:` block. chezmoi registers context7 before the APM step, and apm stops at a server that exists already.

### No language server

The manifest has no `lsp:` block, and the bootstrap installs no language server plugin. Claude Code starts no plugin language server in a cloud session, see [Claude Code](research.md#claude-code). The session has no LSP tool, and the agent uses `rg`, `ast-grep`, `pyright`, and `tsc`.

Until 2026-12-12, a cloud session added an `lsp:` block for pyright to the global manifest, and apm wrote it as the plugin `~/.claude/skills/apm-lsp`. Claude Code loaded that plugin and started no server, so the block is gone.

### A marker file reports a failed install

A failed APM install can leave the skills of an earlier install, and the `90-apm` script exits 0 and does not run again until the manifest changes. So the skills alone do not prove that the last install worked. `scripts/extensions/apm/install.sh` creates `~/.apm/install-failed` before `apm install` and deletes it after an install without an error. `bootstrap.sh` warns while the file exists.

## Setup script

The setup script of an environment runs before Claude Code starts, so Claude Code finds the user settings and the plugins that the bootstrap installed when it reads its settings and scans for plugins. The [README](../README.md#run-the-bootstrap-before-claude-code-starts) has the script. Its details:

- It sets `CLAUDE_CODE_REMOTE=true`, which the guard of the bootstrap needs.
- It exits with the status of the bootstrap. `BOOTSTRAP_STRICT=1` makes the bootstrap exit 1 when it printed a warning, see [Warnings and exit status](#warnings-and-exit-status).
- A session whose setup script failed still starts. Claude Code tells the agent that the script failed, and saves the end of its output in `~/.claude/environment-manager/setup-script-failed`.
- It cannot read the variables of the environment. That is fine, because the context7 helper reads `CONTEXT7_API_KEY` at each connect.
