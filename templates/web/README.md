# Web bootstrap pack

Drop-in pack that brings the coding-agent-config environment into a Claude Code cloud session, so a fresh repository opened on [claude.ai/code](https://claude.ai/code), on Android, or in CI gets the same skills, commands, rules, hooks, and MCP servers as a local machine. It does not install the marketplace plugins.

Cloud sessions start from a minimal base image. None of the config in this repo is present until something installs it. This pack wires a `SessionStart` hook that runs once at the beginning of every session and installs the config before the agent starts working.

Cloud sessions are usually ephemeral, so the hook re-runs from scratch every time. This pack installs the portable config, the tools that the agent hooks run, the APM skills of the root [`apm.yml`](../../apm.yml), and the pyright LSP of the [`apm.yml`](apm.yml) in this folder. It deliberately skips the user-scope Claude plugins from the marketplace and playwright browser binaries, which would push a per-session hook past 5 minutes. See [What gets installed](#what-gets-installed) for the exact scope, and [MCP servers and secrets](#mcp-servers-and-secrets) for the env vars the MCP servers need.

## What is in here

`bootstrap.sh` is the real installer. It is self-contained: it installs its own prerequisites (mise, apm, and the CLI tools in [`mise.toml`](mise.toml)), clones this repo, and applies the config with chezmoi, which also installs the cloud APM manifest. It is hosted in this public repo and fetched raw over https, so it always runs the latest version and lives in exactly one place.

Do not move or rename `bootstrap.sh`. Its path is part of the hook URL in every repository already bootstrapped, and `raw.githubusercontent.com` does not redirect.

## Install into a fresh repo

Ask Claude to "bootstrap this repo for the web", or invoke the `install-agent-resources` skill. That routes to the `install-bootstrap` skill, which is also invocable by exact name.

The skill merges its [`assets/settings.json`](../../dot_claude/skills/install-bootstrap/assets/settings.json) into the target repo's `.claude/settings.json` and keeps every existing key. The file holds the `SessionStart` hook and the `attribution` settings, which hide the Claude Code attribution in commits and pull requests. A re-run does not add a second hook. Do not change the hook object: the merge matches it by value.

The skill asks for a settings profile. `minimal`, the default, also merges the deny list and the `disable*` keys of [`settings-minimal.json`](../../dot_claude/settings-minimal.json) into the same file, which locally the `claude` shell function adds with `--settings`. A cloud session has no such function, and the bootstrap hook cannot add the keys itself: Claude Code builds the permission rules before `SessionStart` runs. The keys apply to everyone who opens the repo with Claude Code. `full` merges `assets/settings.json` only.

Commit the change. The next cloud session that opens the repo runs the hook automatically.

That is all the target repo needs. The global hooks, plugins, and agent instructions come from `~/.claude`, which the bootstrap lays down with chezmoi. The target repo does not carry a copy of the bootstrap script, so there is nothing to keep in sync.

## How it works

The hook in [`assets/settings.json`](../../dot_claude/skills/install-bootstrap/assets/settings.json) is:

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

Claude Code sets `CLAUDE_CODE_REMOTE=true` in cloud environments. `bootstrap.sh` guards on it and exits immediately anywhere else, so committing this pack is harmless for anyone who also opens the repo locally.

## What gets installed

`bootstrap.sh` installs any missing prerequisites (mise and apm), clones this repo to `~/coding-agent-config`, and then:

- **mise install**, which installs the CLI tools in [`mise.toml`](mise.toml) from the URLs and checksums in [`mise.lock`](mise.lock):
  - chezmoi and dcg, which the config needs. The script stops when either one is missing.
  - The tools that the agent hooks run: ruff, shfmt, terraform, and oxfmt for `format-code`; shellcheck, oxlint, rumdl, tflint, yamllint, and ansible-lint for `lint-code`; Vale for `lint-prose`; pyrefly and tsc for `type-check-code`; pyright for the LSP; and the runtimes node and pnpm. A failed install warns and continues, and the last line before "Bootstrap complete" names each missing tool. The `npm:` tools install with aube, the package manager built into mise.
  - The CLI tools that [`rules/tools.md`](../../dot_claude/rules/tools.md) names as preinstalled: fd, mlr (Miller), http (HTTPie), csvkit, and sponge and ts from moreutils.
  - Each binary gets a symlink in `~/.local/bin`, and the script writes that folder to `CLAUDE_ENV_FILE`, so the session's Bash calls find the tools after the hook exits.
- **chezmoi apply**, which lays down the whole `~/.claude` (commands, skills, rules, hooks, `CLAUDE.md`), plus `~/.config`, `~/.agents`, `~/.codex`, `~/.omp`, and `~/.pi`
- **the cloud APM manifest**, as a part of `chezmoi apply`: the skill bundles of the root [`apm.yml`](../../apm.yml) plus the pyright LSP of the [`apm.yml`](apm.yml) in this folder, via `apm install -g` (see the [apm install reference](https://microsoft.github.io/apm/reference/cli/install/)). The chezmoi script `run_onchange_after_90-apm` runs [`scripts/extensions/apm/install.sh`](../../scripts/extensions/apm/install.sh), which builds the manifest at `~/.apm/apm.yml`; see [One global manifest holds the skills and the LSP](#one-global-manifest-holds-the-skills-and-the-lsp). The context7 MCP server is not in it: `chezmoi apply` registers that one, see [MCP servers and secrets](#mcp-servers-and-secrets).
  - The pyright LSP registers only if `pyright-langserver` is on `$PATH`. The mise step puts it in `~/.local/bin` before `chezmoi apply`. Claude Code starts the language server from its own process, not from a Bash call, so the LSP works only if `~/.local/bin` is on the PATH that Claude Code started with.
  - apm writes the LSP as the plugin `~/.claude/skills/apm-lsp`, and Claude Code scans for plugins before the hook runs. To load the LSP in the session that ran the bootstrap, run `/reload-plugins --force`.

It deliberately **skips**, to keep session start fast:

- the user-scope Claude plugins from the marketplace, the `scope: user` rows of the [`install-plugins` catalog](../../dot_claude/skills/install-plugins/assets/plugins.json)
- playwright browser binaries
- the statusline: `settings.json` gets no `statusLine` block and `~/.config/ccstatusline` is not written, because chezmoi gates both on `CLAUDE_CODE_REMOTE`

You keep every local skill, command, rule, hook, the APM skill bundles from the root [`apm.yml`](../../apm.yml), the context7 MCP server, and the pyright LSP. You lose the plugin-provided skills in cloud sessions. For the split between the chezmoi layer and the APM layer, see the root [README.md](../../README.md).

### Getting full parity

If a cloud session needs the full environment, run the complete chain manually once it has started:

```bash
~/coding-agent-config/scripts/extensions/install.sh
```

That adds the plugins, standalone skills, and playwright browsers on top of what the bootstrap already installed. It is the same entry point `just extensions` runs locally.

## Load the LSP at session start

Claude Code scans for plugins and builds its settings before the `SessionStart` hook runs. So the pyright LSP that the hook installs loads only after `/reload-plugins --force`. To load it at startup, also run the bootstrap from the setup script of the cloud environment, which runs before Claude Code starts:

```bash
#!/bin/bash
export CLAUDE_CODE_REMOTE=true BOOTSTRAP_STRICT=1
dir="$HOME/coding-agent-config"
command -v claude >/dev/null || exit 0
[ -d "$dir/.git" ] || git clone --depth 1 https://github.com/hyperfocus1337/coding-agent-config.git "$dir" || exit 1
bash "$dir/templates/web/bootstrap.sh"
```

Set it in the environment's settings under Setup script. The script exits with the status of the bootstrap, and `BOOTSTRAP_STRICT=1` makes the bootstrap exit 1 when it printed a warning, see [A warning fails the setup script, not the hook](#a-warning-fails-the-setup-script-not-the-hook). A session whose setup script failed still starts: Claude Code tells the agent that the script failed, and saves the end of its output in `~/.claude/environment-manager/setup-script-failed`. Keep the `SessionStart` hook: it covers an environment without the setup script, and its second run skips what is in place. The setup script cannot read the environment's variables, which is fine, because the context7 helper reads `CONTEXT7_API_KEY` at each connect, not at install time.

## MCP servers and secrets

`chezmoi apply` registers the one user-scoped MCP server, context7, with a `headersHelper`, `~/.config/context7/headers`. Locally the helper reads the key from the `.env` of this repo. A cloud session clones the repo without `.env`, so there the helper takes `CONTEXT7_API_KEY` from the environment. Set the variable in the platform's environment settings before the session starts. Without it the server still registers, and its requests go without a key.

To also add project-scoped MCP servers, install them per-project with the `install-mcp` skill (catalog in [`docs/scope/mcp-servers.md`](../../docs/scope/mcp-servers.md)) and set the referenced env vars in the cloud environment settings. Enabling MCP per platform is covered in [`docs/mcp/enabling/web.md`](../../docs/mcp/enabling/web.md).

## Git identity

A cloud session does not get your local git identity. Set these variables in the platform's environment settings, with the values from `git config user.name` and `git config user.email` in the repository:

```text
GIT_AUTHOR_NAME=<name>
GIT_AUTHOR_EMAIL=<email>
GIT_COMMITTER_NAME=<name>
GIT_COMMITTER_EMAIL=<email>
```

Git reads these variables before any config file, so they also override an identity that the cloud image sets. Do not put them in the repository's `.claude/settings.json`: its `env` applies to every teammate and to local sessions too. The environment settings apply per environment, not per repository, so a second identity needs a second environment. The `install-bootstrap` skill prints these lines with your values.

## Lessons learned

The prerequisite steps look unusual because a cloud session is not a normal shell. Seven things bit us, and the fixes are why the script reads the way it does.

### apm installs from PyPI, not its official installer

The documented way to install apm is `curl -sSL https://aka.ms/apm-unix | sh`, which downloads a release binary from the `microsoft/apm` GitHub repo. Cloud sessions scope GitHub access to only the session's whitelisted repo, so that download fails with "GitHub access to this repository is not enabled for this session. Use `add_repo` to request access." `add_repo` does not help here: it is an interactive, per-session grant, and the bootstrap runs unattended from the `SessionStart` hook before any interactive turn, so nothing is there to call it. It also only grants a repo's API, while the binary is a release asset served from a separate host that the grant may not cover. apm also ships as the `apm-cli` wheel on PyPI, which the proxy does reach, and the base image already has `uv`, so `uv tool install apm-cli` sidesteps GitHub entirely and needs no grant and no interaction.

### A failed apm step must not abort the rest

The script runs under `set -euo pipefail`. apm is installed before the config clone and `chezmoi apply`, so when the apm install aborted, everything after it, the actually-portable config, never ran, and the failure was silent because `SessionStart` hook errors are not surfaced. The apm install and the APM step of `chezmoi apply` now warn and continue, so the config lands even when apm cannot. The hook tool installs do the same.

### A warning fails the setup script, not the hook

A step that warns and continues leaves the exit status at 0. From the setup script of an environment, nothing read the output, so a session started without the pyright LSP and without a message. `bootstrap.sh` now prints each warning as a `WARN:` line on stdout and counts it. With `BOOTSTRAP_STRICT=1`, which only the setup script sets, a count above 0 makes the script exit 1 after its last step, and the session reports the failed setup script.

One failure needs a marker file. A failed APM install can leave `~/.claude/skills/apm-lsp` from an earlier install, and the chezmoi script `90-apm` exits 0 and does not run again until a manifest changes. So `scripts/extensions/apm/install.sh` creates `~/.apm/install-failed` before `apm install` and deletes it after a clean install, and `bootstrap.sh` warns while the file exists.

The `SessionStart` hook runs without that variable and exits 0 after a warning. The [hooks reference](https://code.claude.com/docs/en/hooks) documents the stdout of a `SessionStart` hook as agent context only for a hook that exits 0, and treats any other status as a hook error, so a nonzero status there can hide the `WARN:` lines.

### An old mise cannot read a newer lockfile

The platform keeps a built container and reuses it for later sessions, so a container can hold the mise of an earlier bootstrap. mise 2026.10.18 reads lockfile format 3 at most, and stopped at the format 5 `mise.lock` with "unsupported lockfile version". Each tool then failed as "not in the lockfile", and the script stopped at `mise which chezmoi`. The `command -v mise` guard does not catch this, because a mise is present. So when `mise install` fails, the script installs the latest mise and runs the install once more.

### CLI tools install with mise in locked mode

The `get.chezmoi.io` installer looks up its tag at `github.com/twpayne/chezmoi/releases/<tag>` before it downloads. The GitHub proxy only serves API requests for repositories attached to the session, so that lookup gets a 403. mise's aqua backend fails the same way: it reads release metadata from `mise-versions.jdx.dev`, which is not on the cloud allowlist, and then falls back to `api.github.com`. Only the `releases/download/` URLs go through.

The script installs mise from npm, then runs `mise install` with `MISE_LOCKED=true` against [`mise.toml`](mise.toml). Locked mode takes each download URL and sha256 checksum from [`mise.lock`](mise.lock), so mise makes no API or versions-host request. A tool with no lockfile entry for the platform fails the install. The `npm:` tools are the exception: `mise.lock` pins them by version, the files in `.mise/locks/` pin their dependencies with integrity hashes, and aube fetches them from the npm registry, which the proxy allows. Do not set `MISE_NPM_PACKAGE_MANAGER=pnpm`: mise refuses an aube lock under pnpm, and the three `npm:` tools are then not installed.

The `pypi:` tools, yamllint, ansible-lint, httpie, and csvkit, work in the same way with uv: `.mise/locks/` holds a `uv.lock` for each, and uv fetches the packages from PyPI. mise needs uv 0.12.10 or later to write and to read those locks. The cloud image has an older uv, so `mise.toml` pins uv too, and mise installs it before the `pypi:` tools. The symlink step then puts that uv in `~/.local/bin`, in place of the uv of the image. `mise lock` needs the same uv version on the machine that locks.

mise installs a `pypi:` tool only when `python` is on `PATH` or mise manages a Python, and `python3` alone does not count. Without one, the install fails with "Python graph installs require an installed interpreter". The cloud image has `python`. For an image with only `python3`, such as the `node:22-bookworm` of `just cloud-tools-check`, the script links `python3` to `~/.local/bin/python` first. The linters run in a venv of that Python, so their dependencies depend on its version.

The `conda:` tool, moreutils, comes from conda-forge, because moreutils has no release binaries. `mise.lock` holds the URL and checksum of the package and of each dependency, and mise downloads them from `conda.anaconda.org`, which the cloud allows by default. Only the moreutils programs get a symlink, not the perl that the package brings for `ts`. Its `parallel` is not GNU parallel.

#### Change the pins

- chezmoi and every tool that the host mise config also pins (dcg, rumdl, tflint, oxfmt, and typescript) follow the host versions. Run `just cloud-tools-bump`, which copies the host pins to `mise.toml`, locks, and runs `just cloud-tools-check`. Then commit `mise.toml`, `mise.lock`, and `.mise/locks/`, and push. The monthly `mise-bump` script in the chezmoi dotfiles repository reminds you when it bumps dcg.
- For another tool, edit `mise.toml`, run `mise lock --platform linux-x64,linux-arm64,macos-arm64` in this folder, run `just cloud-tools-check`, and commit `mise.lock` and `.mise/locks/`.

### `apm install -g` reads a global manifest, not the project one

`-g` installs to user scope from the global manifest at `~/.apm/apm.yml`, not from the `apm.yml` in the current directory. Some apm builds never read the project manifest under `-g` and abort with "No `~/.apm/apm.yml` found" even when run from inside the repo, which is why the earlier `cd "$REPO_DIR" && apm install -g` produced a complete-but-empty install. `scripts/extensions/apm/install.sh` now writes `~/.apm/apm.yml` before installing, which is deterministic across builds and cwd. It also drops `--refresh`, which the [apm install reference](https://microsoft.github.io/apm/reference/cli/install/) documents as not valid with `--global`.

### One global manifest holds the skills and the LSP

`apm install -g` treats `~/.apm/apm.yml` as the whole user-scope install and removes what an earlier manifest put there. `chezmoi apply` installs the skills of the root [`apm.yml`](../../apm.yml) through the `90-apm` script. Installing the [`apm.yml`](apm.yml) of this folder after that removed all of those skills and left only the LSP. The root manifest cannot hold the `lsp:` block itself, because locally it collides with the pyright-lsp plugin.

So the global manifest has one writer, [`scripts/extensions/apm/install.sh`](../../scripts/extensions/apm/install.sh), which the `90-apm` script runs. It copies the root manifest to `~/.apm/apm.yml`. When `CLAUDE_CODE_REMOTE=true`, it also adds the `lsp:` block of this folder's manifest with `yq`, then installs once. `bootstrap.sh` has no APM install of its own. chezmoi runs the `90-apm` script again only when one of the two manifests changes, so a second bootstrap run in the same container skips the install.

Neither manifest has an `mcp:` block. chezmoi registers context7 before the APM step, and apm stops at a server that exists already, so an `mcp:` entry for it made the whole install fail before it reached the LSP.

## Tips

- **Idempotent by design.** Cloud sessions may restart. Every prerequisite is guarded by `command -v`, the repo is refreshed with fetch plus hard reset, the script then runs the refreshed copy of itself, and `mise install` and `chezmoi apply` skip what is already in place, so a re-run is cheap and safe.
- **Fail fast, except for apm and the hook tools.** The script runs under `set -euo pipefail`, so a failed prerequisite aborts before the agent proceeds without required tools. The apm install, the APM step of `chezmoi apply`, and the hook tool installs are the deliberate exceptions: they warn and continue so the portable config still lands when they fail (see [Lessons learned](#lessons-learned)). With `BOOTSTRAP_STRICT=1` the script still runs every step, then exits 1 when a step warned.
- **Re-run from the local copy.** dcg blocks the `curl ... | bash` form of the hook command (rule `heredoc.posix:pipeline-consumer`), so re-run the bootstrap in a session with the command below.
- **Test before relying on it.** Run `bootstrap.sh` in a clean Debian or Ubuntu container with `CLAUDE_CODE_REMOTE=true` to catch missing dependencies before a live session hits them.

To re-run the bootstrap in a session:

```bash
bash ~/coding-agent-config/templates/web/bootstrap.sh
```
