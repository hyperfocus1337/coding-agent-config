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
MISE_VERSION="2026.10.18"

# The prereq installers below drop binaries into ~/.local/bin. Put it on PATH for
# the rest of this run so they resolve.
export PATH="$LOCAL_BIN:$PATH"

# --- Prerequisites ---
# mise installs the CLI tools in templates/web/mise.toml, and apm installs the
# dependencies. The cloud base image ships git, npm, uv, and the claude CLI. Each
# guard lets a restarted session skip work already done.

if ! command -v mise &>/dev/null; then
  echo "==> Installing mise $MISE_VERSION"
  # The mise npm package gets its binary from the npm registry, which the cloud
  # proxy allows. The mise.run installer needs mise.jdx.dev, which it does not.
  npm install -g --prefix "$HOME/.local" --silent "mise@$MISE_VERSION"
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

# --- Python linters for the lint-code hook ---
# Not in mise.toml: the pipx backend needs a mise-managed Python in locked mode.
# uv installs from PyPI, which the cloud proxy allows, into ~/.local/bin. No guard: uv
# replaces another version of the tool and takes 10 ms when the pin is already there.
uv_missing=""
for spec in yamllint==1.38.0 ansible-lint==26.11.1; do
  echo "==> Installing $spec"
  uv tool install "$spec" || uv_missing+=" ${spec%%==*}"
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

# --- APM dependencies (cloud manifest) ---
# `apm install -g` reads the GLOBAL manifest at ~/.apm/apm.yml, not ./apm.yml, and removes
# what an earlier manifest installed there. chezmoi apply above installed the skills of the
# root apm.yml, so the cloud manifest is that file plus the lsp: block of templates/web/apm.yml.
# Installing templates/web/apm.yml alone would delete the skills.
# --refresh is omitted (not valid with -g); --force keeps re-runs idempotent. See
# README "Lessons learned" for the manifest-resolution details.
if command -v apm &>/dev/null; then
  echo "==> Installing APM dependencies (skills, LSP)"
  mkdir -p "$HOME/.apm"
  # The block runs from "  lsp:" to the next top-level key.
  lsp_block="$(awk '/^  lsp:/ { f = 1 } f && /^[^ #]/ { f = 0 } f' "$WEB_DIR/apm.yml")"
  # Put it before the first top-level key that follows dependencies: in the root manifest.
  awk -v block="$lsp_block" '
    /^dependencies:/ { d = 1; print; next }
    d && /^[^ #]/ { if (block != "") print block; d = 0 }
    { print }
  ' "$REPO_DIR/apm.yml" >"$HOME/.apm/apm.yml"
  if ! grep -q '^  lsp:' "$HOME/.apm/apm.yml"; then
    echo "WARN: no lsp: block in the cloud manifest; pyright LSP not installed." >&2
  fi
  if apm install -g --force; then
    # apm writes the LSP as the plugin ~/.claude/skills/apm-lsp. Claude Code
    # scanned for plugins before this hook ran, so this session needs a reload.
    echo "NOTE: run /reload-plugins --force to load the pyright LSP in this session."
  else
    echo "WARN: apm install failed; skills or LSP of the cloud manifest may be missing." >&2
  fi
else
  echo "WARN: 'apm' not found; skipping APM manifest (skills, LSP)." >&2
fi

# --- Report missing hook tools ---
# The hook reports success even when a tool install failed. SessionStart stdout goes into the
# agent's context, so this line tells the agent which hooks cannot work.
missing="$(mise -C "$WEB_DIR" ls --missing | awk '{printf " %s", $1}')$uv_missing"
if [ -n "$missing" ]; then echo "WARN: hook tools missing:$missing"; fi

echo "==> Bootstrap complete"
