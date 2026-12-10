#!/bin/bash

set -e

# Deploy apm.yml deps (MCP servers + skills) to user scope. Idempotent.

# --- Config directory ---
# APM resolves the Claude target relative to CLAUDE_CONFIG_DIR. Point it at the
# container user's home when that home exists and no caller value is set. On the
# host (no /home/$USER) we leave it unset so APM uses claude's built-in default.
# waiting for bug fix: https://github.com/microsoft/apm/issues/2060
CONTAINER_HOME="/home/$(whoami)"
if [ -z "${CLAUDE_CONFIG_DIR:-}" ] && [ -d "$CONTAINER_HOME" ]; then
  export CLAUDE_CONFIG_DIR="$CONTAINER_HOME/.claude"
fi

# --- Environment ---
# Resolve repo root from this script's location.
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"

# APM prompts for API keys when they're absent from the env. direnv normally
# loads .env through .envrc, but a fresh checkout (no `direnv allow`) leaves it
# unset. Source .env directly so this works with or without direnv.
if [ -z "${CONTEXT7_API_KEY:-}" ] && [ -f "$REPO_ROOT/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  . "$REPO_ROOT/.env"
  set +a
fi

# apm checks every ref against the GitHub API, which allows 60 requests an hour without a token.
# apm.yml has about 30 refs, so lend apm the gh login when the caller set no token.
if [ -z "${GH_TOKEN:-}" ] && command -v gh >/dev/null && GH_TOKEN="$(gh auth token 2>/dev/null)"; then
  export GH_TOKEN
fi

# --- Install ---
# Stage manifest: `apm install -g` reads ~/.apm/, not $PWD.
echo "==> Staging apm.yml manifest"
mkdir -p "$HOME/.apm"
cp "$REPO_ROOT/apm.yml" "$HOME/.apm/apm.yml"

# Install latest. No committed lockfile: we always want newest upstream skills.
# --update: re-resolve refs to latest every run (else the ~/.apm lock apm writes
# on first run pins subsequent runs). --force: overwrite on collision (idempotent
# re-runs, adopt pre-existing skills).
echo "==> Installing apm deps (MCP servers + skills)"
apm install -g --update --force
echo "==> APM install done"

# --- Drift check ---
# apm.yml copies the Matt Pocock skill list from upstream plugin.json by hand. Warn when the two
# differ; a failed fetch skips the check, so it never fails the install.
PREFIX="mattpocock/skills/skills/"
# Without pipefail a failed curl still exits 0 here, so an empty list marks the failed fetch.
upstream="$(curl -fsSL https://raw.githubusercontent.com/mattpocock/skills/main/.claude-plugin/plugin.json |
  jq -r '.skills[] | sub("^\\./skills/"; "")' 2>/dev/null | sort)"
if [ -n "$upstream" ]; then
  ours="$(yq -r '.dependencies.apm[] | select(has("git")) | .git | select(test("^'"$PREFIX"'"))
    | sub("^'"$PREFIX"'"; "")' "$REPO_ROOT/apm.yml" | sort)"
  if [ "$upstream" != "$ours" ]; then
    echo "WARNING: apm.yml and upstream mattpocock/skills plugin.json list different skills."
    echo "Add or remove these git: $PREFIX<skill> entries in apm.yml:"
    comm -13 <(echo "$ours") <(echo "$upstream") | sed 's/^/  add:    /'
    comm -23 <(echo "$ours") <(echo "$upstream") | sed 's/^/  remove: /'
  fi
else
  echo "WARNING: could not fetch the upstream mattpocock/skills plugin.json, drift check skipped."
fi
