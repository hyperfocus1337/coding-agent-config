#!/bin/bash
#
# Bootstrap for Claude Code cloud sessions (claude.ai/code web, Android, CI). The SessionStart hook
# of a bootstrapped repository pipes this file to bash, so it must be self-contained. README.md
# lists what it installs and skips, and docs/implementation.md gives the reason for each step.

set -euo pipefail

# --- Guard: cloud sessions only ---
if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

# --- Warnings ---
# A warning goes to stdout, which a SessionStart hook puts into the agent's context. The script
# exits 0 after a warning, or 1 after its last step when BOOTSTRAP_STRICT=1.
warnings=0
warn() {
  echo "WARN: $*"
  warnings=$((warnings + 1))
}

REPO_URL="https://github.com/hyperfocus1337/coding-agent-config.git"
REPO_DIR="$HOME/coding-agent-config"
LOCAL_BIN="$HOME/.local/bin"

export PATH="$LOCAL_BIN:$PATH"

# --- Prerequisites ---
if ! command -v mise &>/dev/null; then
  echo "==> Installing mise"
  # npm, not mise.run or pnpm: the cloud proxy blocks the first, and the second gets no binary.
  npm install -g --prefix "$HOME/.local" --silent mise@latest
fi

if ! command -v apm &>/dev/null; then
  echo "==> Installing apm (agent package manager)"
  # From PyPI: a cloud session cannot reach the official installer.
  uv tool install apm-cli ||
    warn "apm-cli install failed; skipping APM manifest."
fi

# --- Clone or update the config repo ---
if [ -z "${BOOTSTRAP_REEXEC:-}" ]; then
  if [ -d "$REPO_DIR/.git" ]; then
    echo "==> Updating coding-agent-config"
    git -C "$REPO_DIR" fetch --depth 1 origin main
    git -C "$REPO_DIR" reset --hard origin/main
  else
    echo "==> Cloning coding-agent-config"
    git clone --depth 1 "$REPO_URL" "$REPO_DIR"
  fi
  # The piped copy of this file can be 5 minutes old, so run the copy in the clone.
  BOOTSTRAP_REEXEC=1 exec bash "$REPO_DIR/templates/web/bootstrap.sh"
fi

# --- CLI tools from templates/web/tools/mise.toml ---
# mise installs a pypi: tool only when `python` is on PATH.
if ! command -v python &>/dev/null && command -v python3 &>/dev/null; then
  mkdir -p "$LOCAL_BIN"
  ln -s "$(command -v python3)" "$LOCAL_BIN/python"
fi
echo "==> Installing CLI tools with mise"
TOOLS_DIR="$REPO_DIR/templates/web/tools"
# Locked mode: mise takes each URL and checksum from mise.lock and sends no lookup request.
export MISE_LOCKED=true MISE_USE_VERSIONS_HOST=false
if ! mise -C "$TOOLS_DIR" install; then
  # A reused container can hold a mise that is too old to read mise.lock.
  echo "==> mise install failed; updating mise, then installing again"
  npm install -g --prefix "$HOME/.local" --silent mise@latest ||
    warn "mise update failed."
  mise -C "$TOOLS_DIR" install ||
    warn "mise install failed; some hook tools may be missing."
fi
# chezmoi and dcg are required. The other tools are optional, so their failed install only warns.
mise -C "$TOOLS_DIR" which chezmoi >/dev/null
mise -C "$TOOLS_DIR" which dcg >/dev/null
# The session's Bash calls and the agent hooks find the tools in ~/.local/bin, not through mise.
for dir in $(mise -C "$TOOLS_DIR" bin-paths); do
  for bin in "$dir"/*; do
    if [ -f "$bin" ] && [ -x "$bin" ]; then ln -sf "$bin" "$LOCAL_BIN/"; fi
  done
done

if [ -n "${CLAUDE_ENV_FILE:-}" ]; then
  echo "export PATH=\"$LOCAL_BIN:\$PATH\"" >>"$CLAUDE_ENV_FILE"
fi

# --- Hook toggles ---
# block-destructive-commands is off in every cloud session. This is the key and the file that
# `/toggle-hook --global block-destructive-commands` writes. It comes before the apply, so the
# guard is never on without it. docs/implementation.md gives the cost.
git config --file "${GIT_CONFIG_GLOBAL:-$HOME/.gitconfig}" \
  agent-hook.block-destructive-commands.enabled false

# --- Apply portable config to $HOME ---
echo "==> Applying config with chezmoi"
chezmoi apply --source "$REPO_DIR" --destination "$HOME"

# chezmoi registers context7 only when its script changes, and the entry can be gone by now.
if command -v claude &>/dev/null && ! claude mcp get context7 &>/dev/null; then
  echo "==> Registering the context7 MCP server again"
  bash "$REPO_DIR/.chezmoiscripts/run_onchange_after_10-context7-mcp.sh.tmpl" ||
    warn "context7 MCP server not registered."
fi

# --- APM dependencies ---
# No install here: chezmoi apply ran it. This step only reports the result.
# The warning of a failed apm-cli install came before the second run, which does not count it.
if ! command -v apm &>/dev/null; then
  warn "no apm; the APM skills are not installed."
fi
# scripts/extensions/apm/install.sh keeps this marker until an install ends without an error.
if [ -e "$HOME/.apm/install-failed" ]; then
  warn "the last APM install failed; fix the cause, then run $REPO_DIR/scripts/extensions/apm/install.sh"
fi

# --- Report missing hook tools ---
missing="$(mise -C "$TOOLS_DIR" ls --missing | awk '{printf " %s", $1}')"
if [ -n "$missing" ]; then warn "hook tools missing:$missing"; fi

echo "==> Bootstrap complete"
if [ "${BOOTSTRAP_STRICT:-}" = "1" ] && [ "$warnings" -gt 0 ]; then
  echo "ERROR: $warnings warning(s) above, and BOOTSTRAP_STRICT=1 makes each one an error." >&2
  exit 1
fi
