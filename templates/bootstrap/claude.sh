#!/usr/bin/env bash
# The SessionStart hook downloads this file before Bash runs it.
set -euo pipefail

[[ "${CLAUDE_CODE_REMOTE:-}" == true ]] || exit 0
REPO_DIR="$HOME/coding-agent-config"
REPO_URL=https://github.com/hyperfocus1337/coding-agent-config.git
if [[ -z "${BOOTSTRAP_REEXEC:-}" ]]; then
  if [[ -L "$REPO_DIR" || -L "$REPO_DIR/.git" ]]; then
    echo "Refusing to update a symlinked bootstrap checkout: $REPO_DIR" >&2
    exit 1
  fi
  if [[ -d "$REPO_DIR/.git" ]]; then
    if [[ $(git -C "$REPO_DIR" config --local --get-all remote.origin.url) != "$REPO_URL" ]]; then
      echo "Refusing to reset $REPO_DIR: expected origin $REPO_URL" >&2
      exit 1
    fi
    echo "==> Updating coding-agent-config"
    git -C "$REPO_DIR" fetch --depth 1 origin +refs/heads/main:refs/remotes/origin/main
    git -C "$REPO_DIR" reset --hard origin/main
  else
    echo "==> Cloning coding-agent-config"
    git clone --depth 1 --branch main "$REPO_URL" "$REPO_DIR"
  fi
  # The raw URL can lag behind main. Run the file that matches the library and locks.
  BOOTSTRAP_REEXEC=1 exec bash "$REPO_DIR/templates/bootstrap/claude.sh"
fi

# Claude Code receives stdout only when the hook exits 0. Strict setup fails at the end.
warnings=0
warn() {
  echo "WARN: $*"
  warnings=$((warnings + 1))
}

# shellcheck source=templates/bootstrap/lib/bootstrap.sh
source "$REPO_DIR/templates/bootstrap/lib/bootstrap.sh"
install_cloud_tools warn
install_git ||
  warn "git is too old for the hooks in ~/.config/git/config, so block-secret-commits and block-commit-attribution do not run."
install_apm || warn "apm-cli install failed; APM skills may be missing."
if [[ -n "${CLAUDE_ENV_FILE:-}" ]]; then
  echo "export PATH=\"$LOCAL_BIN:\$PATH\"" >>"$CLAUDE_ENV_FILE"
fi

# Only Claude Code cloud sessions opt out of this guard. Set the toggle before the apply.
git config --file "${GIT_CONFIG_GLOBAL:-$HOME/.gitconfig}" \
  agent-hook.block-destructive-commands.enabled false

echo "==> Applying config with chezmoi"
chezmoi apply --source "$REPO_DIR" --destination "$HOME"

# A session can lose the registration between setup and the SessionStart hook.
if command -v claude >/dev/null && ! claude mcp get context7 &>/dev/null; then
  bash "$REPO_DIR/.chezmoiscripts/run_onchange_after_10-context7-mcp.sh.tmpl" ||
    warn "context7 MCP server not registered."
fi

if ! report=$(verify_apm_skills "$REPO_DIR/apm.yml" 2>&1); then
  warn "$report Fix the cause, then run $REPO_DIR/scripts/extensions/apm/install.sh"
fi
if ! report=$(verify_cloud_tools 2>&1); then
  warn "Cloud tool check failed: $report"
fi

echo "==> Bootstrap complete"
if [[ "${BOOTSTRAP_STRICT:-}" == 1 && "$warnings" -gt 0 ]]; then
  echo "ERROR: $warnings warning(s) with BOOTSTRAP_STRICT=1." >&2
  exit 1
fi
