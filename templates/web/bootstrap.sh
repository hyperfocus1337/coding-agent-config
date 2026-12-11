#!/bin/bash
#
# Lite bootstrap for Claude Code cloud sessions (claude.ai/code web, Android, CI).
# The SessionStart hook that the install-bootstrap skill merges into a repo fetches
# this file raw over https and pipes it to bash, so it must be self-contained.
#
# It installs the portable config: the whole ~/.claude (skills, commands, rules,
# hooks, CLAUDE.md), the formatters, linters, and type checkers that the agent
# hooks run, plus the APM skills of the root apm.yml and the pyright LSP of the
# apm.yml in this folder. It deliberately skips the Claude plugin
# marketplace and playwright browsers, which would turn a per-session hook into a
# multi-minute install. The statusline is left out: chezmoi drops it when
# CLAUDE_CODE_REMOTE=true. See README.md for the trade-off and MCP secret setup.
#
# No-op on local machines, where the config already exists.

set -euo pipefail

# --- Guard: remote only ---
# Claude Code sets CLAUDE_CODE_REMOTE=true in cloud environments. Exit immediately
# elsewhere so running this on a local machine changes nothing.
if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

REPO_URL="https://github.com/hyperfocus1337/coding-agent-config.git"
REPO_DIR="$HOME/coding-agent-config"
LOCAL_BIN="$HOME/.local/bin"

# The prereq installers below drop binaries into ~/.local/bin. Put it on PATH for
# the rest of this run so they resolve.
export PATH="$LOCAL_BIN:$PATH"

# --- Prerequisites ---
# mise installs the CLI tools in templates/web/mise.toml, and apm installs the
# dependencies. The cloud base image ships git, npm, uv, and the claude CLI. Each
# guard lets a restarted session skip work already done.

if ! command -v mise &>/dev/null; then
  # The latest mise, as on the host and in the devcontainer. It reads the lockfile format that the
  # host mise writes.
  echo "==> Installing mise"
  # The mise npm package gets its binary from the npm registry, which the cloud
  # proxy allows. The mise.run installer needs mise.jdx.dev, which it does not.
  # npm, not pnpm: the preinstall script of the package runs `npm install` itself to
  # get the binary, and pnpm 10 skips that script unless --allow-build=mise is set.
  npm install -g --prefix "$HOME/.local" --silent mise@latest
fi

if ! command -v apm &>/dev/null; then
  echo "==> Installing apm (agent package manager)"
  # Install the apm-cli wheel from PyPI with uv, not the aka.ms/apm-unix binary
  # installer (GitHub-scoped out in cloud sessions). Non-fatal so the config
  # still lands if it fails. See README "Lessons learned" for why.
  uv tool install apm-cli ||
    echo "WARN: apm-cli install failed; skipping APM manifest." >&2
fi

# --- Clone or update the config repo ---
if [ -z "${BOOTSTRAP_REEXEC:-}" ]; then
  if [ -d "$REPO_DIR/.git" ]; then
    echo "==> Updating coding-agent-config"
    # fetch + hard reset is idempotent and survives any divergence in the throwaway
    # clone, where a plain pull could stall on a non-fast-forward.
    git -C "$REPO_DIR" fetch --depth 1 origin main
    git -C "$REPO_DIR" reset --hard origin/main
  else
    echo "==> Cloning coding-agent-config"
    git clone --depth 1 "$REPO_URL" "$REPO_DIR"
  fi
  # raw.githubusercontent.com can serve a copy of this file up to 5 minutes old, so
  # run the copy that matches the clone's mise.toml and lock files.
  BOOTSTRAP_REEXEC=1 exec bash "$REPO_DIR/templates/web/bootstrap.sh"
fi

# --- CLI tools from templates/web/mise.toml ---
# Locked mode takes each download URL and checksum from mise.lock, so mise skips
# the GitHub release lookups that the cloud proxy answers with 403. With the
# versions host off, mise sends no requests to mise-versions.jdx.dev, which is
# not on the cloud allowlist.
# The npm: tools install from the npm registry with the aube package manager that is
# built into mise. It reads the .mise/locks files that mise lock writes, and pnpm cannot.
# The pypi: tools (yamllint, ansible-lint) install from PyPI with the uv that mise.toml pins:
# the uv of the cloud image is too old for the uv.lock files in .mise/locks.
# mise installs a pypi: tool only when `python` is on PATH or mise manages a Python. The cloud
# image has `python`. An image with only `python3`, such as node:22-bookworm in
# scripts/cloud/check.sh, gets a link.
if ! command -v python &>/dev/null && command -v python3 &>/dev/null; then
  mkdir -p "$LOCAL_BIN"
  ln -s "$(command -v python3)" "$LOCAL_BIN/python"
fi
echo "==> Installing CLI tools with mise"
WEB_DIR="$REPO_DIR/templates/web"
export MISE_LOCKED=true MISE_USE_VERSIONS_HOST=false
# The hook tools are optional, so a failed install warns. chezmoi and dcg are
# required: `mise which` stops the script when either is missing.
mise -C "$WEB_DIR" install ||
  echo "WARN: mise install failed; some hook tools may be missing." >&2
mise -C "$WEB_DIR" which chezmoi >/dev/null
mise -C "$WEB_DIR" which dcg >/dev/null
# Link every tool binary into ~/.local/bin, which CLAUDE_ENV_FILE puts on PATH for
# the session's Bash calls below. A mise shim would not work there: the session's
# repo has no mise config that selects these tools. Every agent hook runs dcg from
# ~/.local/bin/dcg, see dot_claude/hooks/block-destructive-commands/README.md.
for dir in $(mise -C "$WEB_DIR" bin-paths); do
  for bin in "$dir"/*; do
    if [ -f "$bin" ] && [ -x "$bin" ]; then ln -sf "$bin" "$LOCAL_BIN/"; fi
  done
done

# Claude Code runs CLAUDE_ENV_FILE before each Bash command, so the binaries in
# ~/.local/bin resolve after this hook exits too.
if [ -n "${CLAUDE_ENV_FILE:-}" ]; then
  echo "export PATH=\"$LOCAL_BIN:\$PATH\"" >>"$CLAUDE_ENV_FILE"
fi

# --- Apply portable config to $HOME ---
echo "==> Applying config with chezmoi"
chezmoi apply --source "$REPO_DIR" --destination "$HOME"

# chezmoi runs the context7 script only when the script changes. A run from the environment's
# setup script happens before Claude Code starts, and the entry can be gone when the hook runs
# this file again, so register the server again when Claude Code does not have it.
if command -v claude &>/dev/null && ! claude mcp get context7 &>/dev/null; then
  echo "==> Registering the context7 MCP server again"
  bash "$REPO_DIR/.chezmoiscripts/run_onchange_after_10-context7-mcp.sh.tmpl" ||
    echo "WARN: context7 MCP server not registered." >&2
fi

# --- APM dependencies ---
# No install here: chezmoi apply above ran .chezmoiscripts/run_onchange_after_90-apm, the one
# writer of the global manifest ~/.apm/apm.yml. In a cloud session it installs the skills of the
# root apm.yml plus the lsp: block of templates/web/apm.yml. See README "Lessons learned".
if [ -d "$HOME/.claude/skills/apm-lsp" ]; then
  # apm writes the LSP as that plugin. Claude Code scanned for plugins before this hook ran,
  # so this session needs a reload.
  echo "NOTE: run /reload-plugins --force to load the pyright LSP in this session."
else
  echo "WARN: no ~/.claude/skills/apm-lsp; the APM install did not add the pyright LSP." >&2
fi

# --- Report missing hook tools ---
# The hook reports success even when a tool install failed. SessionStart stdout goes into the
# agent's context, so this line tells the agent which hooks cannot work.
missing="$(mise -C "$WEB_DIR" ls --missing | awk '{printf " %s", $1}')"
if [ -n "$missing" ]; then echo "WARN: hook tools missing:$missing"; fi

echo "==> Bootstrap complete"
