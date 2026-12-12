# Implementation notes

How [`bootstrap.sh`](../bootstrap.sh) installs the config in a cloud session, and why each step is written as it is. [README.md](../README.md) describes what the pack does for you, and this file is for a person who changes the script.

The steps look unusual because a cloud session is not a normal shell. Most sections below name the failure that led to the step.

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

| Step | What the script does                                                                                      | Section                                               |
| ---- | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| 1    | Exits unless `CLAUDE_CODE_REMOTE=true`.                                                                   | [Guard](#guard)                                       |
| 2    | Installs mise and apm when they are missing.                                                              | [Prerequisites](#prerequisites)                       |
| 3    | Clones this repository to `~/coding-agent-config`, or updates the clone, then runs the copy in the clone. | [Clone and second run](#clone-and-second-run)         |
| 4    | Installs the CLI tools of [`mise.toml`](../mise.toml) and links them into `~/.local/bin`.                 | [CLI tools](#cli-tools)                               |
| 5    | Runs `chezmoi apply`, which also runs the APM install, and registers context7 again when it is gone.      | [Config](#config) and [APM](#apm)                     |
| 6    | Reports the result of the APM install and the missing tools, then sets the exit status from the warnings. | [Warnings and exit status](#warnings-and-exit-status) |

A cloud session can restart, and the platform reuses a built container for later sessions. So each step skips work that is done: a `command -v` guard covers each prerequisite, the clone gets a fetch and a hard reset, and `mise install` and `chezmoi apply` skip what is in place. A second run is cheap and safe.

## Guard

Claude Code sets `CLAUDE_CODE_REMOTE=true` in cloud environments. The script exits immediately anywhere else, so the hook changes nothing for a person who opens a bootstrapped repository locally, where the config already exists.

## Warnings and exit status

The script runs under `set -euo pipefail`, so a failed step stops it before the agent works without required tools. Three kinds of steps are the exceptions: the apm install, the APM step of `chezmoi apply`, and the installs of the hook tools. They warn and continue, so the portable config still lands when they fail.

### A failed apm step must not abort the rest

The apm install runs before the clone and `chezmoi apply`. When it stopped the script, the portable config never installed, and nothing showed the failure, because the errors of a `SessionStart` hook are not shown. So the apm install and the APM step of `chezmoi apply` warn and continue. The hook tool installs do the same.

### A warning fails the setup script, not the hook

A step that warns and continues leaves the exit status at 0. From the setup script of an environment, nothing read the output, so a session started without the pyright LSP and without a message. The script now prints each warning as a `WARN:` line on stdout and counts it. With `BOOTSTRAP_STRICT=1`, which only the setup script sets, a count above 0 makes the script exit 1 after its last step, and the session reports the failed setup script. The script still runs every step first.

The `SessionStart` hook runs without that variable and exits 0 after a warning. The [hooks reference](https://code.claude.com/docs/en/hooks) documents the stdout of a `SessionStart` hook as agent context only for a hook that exits 0, and treats any other status as a hook error. So a nonzero status there can hide the `WARN:` lines.

The count starts again when the script runs the copy in the clone, so a warning before that point is not counted. The only such warning is a failed apm install, and the check for the pyright LSP in step 6 reports that failure too.

## Prerequisites

mise installs the CLI tools in [`mise.toml`](../mise.toml), and apm installs the APM dependencies. The cloud base image ships git, npm, uv, and the claude CLI. Both installers put their binaries in `~/.local/bin`, so the script puts that folder on `PATH` for the rest of its run.

### mise installs from npm

The script installs the `mise` npm package with `npm install -g`, for three reasons:

- The package gets its binary from the npm registry, which the cloud proxy allows. The `mise.run` installer needs `mise.jdx.dev`, which the proxy does not allow.
- The `preinstall` script of the package runs `npm install` itself to get the binary. pnpm 10 skips that script unless `--allow-build=mise` is set, so the script uses npm here, not pnpm.
- The version is `latest`, as on the host and in the devcontainer. The latest mise reads the lockfile format that the host mise writes.

### apm installs from PyPI, not its official installer

The documented way to install apm is `curl -sSL https://aka.ms/apm-unix | sh`, which downloads a release binary from the `microsoft/apm` GitHub repository. A cloud session scopes GitHub access to the repositories of the session, so that download fails with "GitHub access to this repository is not enabled for this session. Use `add_repo` to request access."

`add_repo` does not help here. It is an interactive grant for one session, and the bootstrap runs unattended from the `SessionStart` hook before any interactive turn, so nothing is there to call it. It also grants only the API of a repository, while the binary is a release asset on a separate host that the grant may not cover.

apm also ships as the `apm-cli` wheel on PyPI, which the proxy does reach, and the base image already has `uv`. So `uv tool install apm-cli` needs no GitHub access, no grant, and no interaction.

## Clone and second run

The script clones this repository to `~/coding-agent-config` with depth 1. When the clone exists, it runs a fetch and a hard reset to `origin/main`. That pair gives the same result on each run and survives any divergence in the throwaway clone, where a plain pull could stall on a non-fast-forward.

`raw.githubusercontent.com` can serve a copy of `bootstrap.sh` that is up to 5 minutes old. So the script then runs the copy in the clone, which matches the `mise.toml` and the lock files of the clone. It sets `BOOTSTRAP_REEXEC=1` for that run, and the copy skips the clone step when the variable is set.

## CLI tools

`mise install` installs the tools in [`mise.toml`](../mise.toml) from the URLs and checksums in [`mise.lock`](../mise.lock). chezmoi and dcg are required: `mise which` stops the script when either one is missing. The other tools are optional. A failed install warns, and the last line before "Bootstrap complete" names each missing tool, with the list from `mise ls --missing`.

### CLI tools install with mise in locked mode

The `get.chezmoi.io` installer looks up its tag at `github.com/twpayne/chezmoi/releases/<tag>` before it downloads. The GitHub proxy only serves API requests for repositories attached to the session, so that lookup gets a 403. The aqua backend of mise fails the same way: it reads release metadata from `mise-versions.jdx.dev`, which is not on the cloud allowlist, and then falls back to `api.github.com`. Only the `releases/download/` URLs go through.

So the script runs `mise install` with `MISE_LOCKED=true` and `MISE_USE_VERSIONS_HOST=false`. Locked mode takes each download URL and sha256 checksum from `mise.lock`, so mise makes no API request and no request to the versions host. A tool with no lockfile entry for the platform fails the install.

Three kinds of tools do not come from a release URL:

- **`npm:` tools.** `mise.lock` pins them by version, and the files in `.mise/locks/` pin their dependencies with integrity hashes. aube, the package manager built into mise, fetches them from the npm registry, which the proxy allows. Do not set `MISE_NPM_PACKAGE_MANAGER=pnpm`: mise refuses an aube lock under pnpm, and the `npm:` tools are then not installed.
- **`pypi:` tools** (yamllint, ansible-lint, httpie, and csvkit). `.mise/locks/` holds a `uv.lock` for each, and uv fetches the packages from PyPI. mise needs uv 0.12.10 or later to write and to read those locks. The cloud image has an older uv, so `mise.toml` pins uv too, and mise installs it before the `pypi:` tools. `mise lock` needs the same uv version on the machine that locks.
- **The `conda:` tool** (moreutils). moreutils has no release binaries, so it comes from conda-forge. `mise.lock` holds the URL and checksum of the package and of each dependency, and mise downloads them from `conda.anaconda.org`, which the cloud allows by default. Its `parallel` is not GNU parallel.

mise installs a `pypi:` tool only when `python` is on `PATH` or mise manages a Python, and `python3` alone does not count. Without one, the install fails with "Python graph installs require an installed interpreter". The cloud image has `python`. For an image with only `python3`, such as the `node:22-bookworm` of `just cloud-tools-check`, the script links `python3` to `~/.local/bin/python` first. The linters run in a venv of that Python, so their dependencies depend on its version.

### An old mise cannot read a newer lockfile

A reused container can hold the mise of an earlier bootstrap. mise 2026.10.18 reads lockfile format 3 at most, and stopped at the format 5 `mise.lock` with "unsupported lockfile version". Each tool then failed as "not in the lockfile", and the script stopped at `mise which chezmoi`. The `command -v mise` guard does not catch this, because a mise is present. So when `mise install` fails, the script installs the latest mise and runs the install once more.

### Tools get a symlink in `~/.local/bin`

The script links each tool binary into `~/.local/bin`. A mise shim would not work there, because the repository of the session has no mise config that selects these tools. Three details follow:

- The script writes the folder to `CLAUDE_ENV_FILE`. Claude Code runs that file before each Bash command, so the session's Bash calls find the tools after the hook exits.
- Every agent hook runs dcg from `~/.local/bin/dcg`, see the [`block-destructive-commands` README](../../../dot_claude/hooks/block-destructive-commands/README.md).
- The uv that `mise.toml` pins replaces the uv of the image there. Of the moreutils package, only the moreutils programs get a symlink, not the perl that the package brings for `ts`.

### Change the pins

- chezmoi and every tool that the host mise config also pins (dcg, rumdl, tflint, oxfmt, and typescript) follow the host versions. Run `just cloud-tools-bump`, which copies the host pins to `mise.toml`, locks, and runs `just cloud-tools-check`. Then commit `mise.toml`, `mise.lock`, and `.mise/locks/`, and push. The monthly `mise-bump` script in the chezmoi dotfiles repository reminds you when it bumps dcg.
- For another tool, edit `mise.toml`, run `mise lock --platform linux-x64,linux-arm64,macos-arm64` in the `templates/web` folder, run `just cloud-tools-check`, and commit `mise.lock` and `.mise/locks/`.

Every cloud session fetches these files from `main`, so push only after `just cloud-tools-check` passes. See [`scripts/cloud/README.md`](../../../scripts/cloud/README.md) for the two scripts.

## Config

`chezmoi apply` writes the whole `~/.claude` (commands, skills, rules, hooks, `CLAUDE.md`), plus `~/.config`, `~/.agents`, `~/.codex`, `~/.omp`, and `~/.pi`. Its scripts also register the context7 MCP server and run the APM install, see [APM](#apm).

The statusline is left out: `settings.json` gets no `statusLine` block and `~/.config/ccstatusline` is not written, because chezmoi gates both on `CLAUDE_CODE_REMOTE`. The script also skips the user-scope Claude plugins and the playwright browsers, which [`scripts/extensions/install.sh`](../../../scripts/extensions/install.sh) installs.

### The context7 MCP server

`chezmoi apply` registers the one user-scoped MCP server, context7, with a `headersHelper`, `~/.config/context7/headers`. Locally the helper reads the key from the `.env` of this repository. A cloud session clones the repository without `.env`, so there the helper takes `CONTEXT7_API_KEY` from the environment. The helper reads the variable at each connect, not at install time.

chezmoi runs the context7 script only when the script changes. A run from the setup script of an environment happens before Claude Code starts, and the entry can be gone when the hook runs the bootstrap again. So the script registers the server again when `claude mcp get context7` does not find it.

## APM

The script has no APM install of its own. `chezmoi apply` runs the chezmoi script `run_onchange_after_90-apm`, which runs [`scripts/extensions/apm/install.sh`](../../../scripts/extensions/apm/install.sh). In a cloud session, that script installs the skill bundles of the root [`apm.yml`](../../../apm.yml) plus the pyright LSP of the [`apm.yml`](../apm.yml) in the `templates/web` folder, with `apm install -g` (see the [apm install reference](https://microsoft.github.io/apm/reference/cli/install/)).

### `apm install -g` reads a global manifest, not the project one

`-g` installs to user scope from the global manifest at `~/.apm/apm.yml`, not from the `apm.yml` in the current directory. Some apm builds never read the project manifest under `-g` and stop with "No `~/.apm/apm.yml` found", also when they run from inside the repository. That is why the earlier `cd "$REPO_DIR" && apm install -g` gave an install that completed but was empty.

`scripts/extensions/apm/install.sh` now writes `~/.apm/apm.yml` before it installs, which gives the same result for each apm build and each working directory. It also drops `--refresh`, which the [apm install reference](https://microsoft.github.io/apm/reference/cli/install/) documents as not valid with `--global`.

### One global manifest holds the skills and the LSP

`apm install -g` treats `~/.apm/apm.yml` as the whole user-scope install and removes what an earlier manifest put there. `chezmoi apply` installs the skills of the root [`apm.yml`](../../../apm.yml) through the `90-apm` script. Installing the [`apm.yml`](../apm.yml) of the `templates/web` folder after that removed all of those skills and left only the LSP. The root manifest cannot hold the `lsp:` block itself, because locally it collides with the pyright-lsp plugin.

So the global manifest has one writer, [`scripts/extensions/apm/install.sh`](../../../scripts/extensions/apm/install.sh). It copies the root manifest to `~/.apm/apm.yml`. When `CLAUDE_CODE_REMOTE=true`, it also adds the `lsp:` block of the `templates/web` manifest with `yq`, then installs once. chezmoi runs the `90-apm` script again only when one of the two manifests changes, so a second bootstrap run in the same container skips the install.

Neither manifest has an `mcp:` block. chezmoi registers context7 before the APM step, and apm stops at a server that exists already. An `mcp:` entry for context7 made the whole install fail before it reached the LSP.

### The pyright LSP loads after a reload

The pyright LSP registers only if `pyright-langserver` is on `PATH`. The mise step puts it in `~/.local/bin` before `chezmoi apply`. Claude Code starts the language server from its own process, not from a Bash call, so the LSP works only if `~/.local/bin` is on the `PATH` that Claude Code started with.

apm writes the LSP as the plugin `~/.claude/skills/apm-lsp`. Claude Code scans for plugins and builds its settings before the `SessionStart` hook runs, so the session that ran the bootstrap needs `/reload-plugins --force`. The script prints a `NOTE:` line that says so when the plugin folder exists, and a warning when it does not.

### A marker file reports a failed install

A failed APM install can leave `~/.claude/skills/apm-lsp` from an earlier install, and the `90-apm` script exits 0 and does not run again until a manifest changes. So the folder alone does not prove that the last install worked. `scripts/extensions/apm/install.sh` creates `~/.apm/install-failed` before `apm install` and deletes it after an install without an error. `bootstrap.sh` warns while the file exists.

## Setup script

The setup script of an environment runs before Claude Code starts, so the plugin scan finds the pyright LSP that the bootstrap installed. The [README](../README.md#load-the-lsp-at-session-start) has the script. Its details:

- It sets `CLAUDE_CODE_REMOTE=true`, which the guard of the bootstrap needs.
- It exits with the status of the bootstrap. `BOOTSTRAP_STRICT=1` makes the bootstrap exit 1 when it printed a warning, see [A warning fails the setup script, not the hook](#a-warning-fails-the-setup-script-not-the-hook).
- A session whose setup script failed still starts. Claude Code tells the agent that the script failed, and saves the end of its output in `~/.claude/environment-manager/setup-script-failed`.
- It cannot read the variables of the environment. That is fine, because the context7 helper reads `CONTEXT7_API_KEY` at each connect.

## Test

- Run `bootstrap.sh` in a clean Debian or Ubuntu container with `CLAUDE_CODE_REMOTE=true`, to find missing dependencies before a live session does.
- Run `just cloud-tools-check` after a change to the mise steps, `mise.toml`, or `mise.lock`. [`scripts/cloud/check.sh`](../../../scripts/cloud/check.sh) mirrors the mise steps of `bootstrap.sh`, so change both together.
- In a cloud session, run `bash ~/coding-agent-config/templates/web/bootstrap.sh`. dcg blocks the `curl ... | bash` form of the hook command (rule `heredoc.posix:pipeline-consumer`).
