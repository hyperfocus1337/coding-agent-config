#!/bin/bash

set -e

# Install every user-scope plugin declared in the install-plugins catalog.
# The catalog is the single declaration of which plugins belong at user scope;
# this script only executes it. Rows scoped `project` or `local` are installed
# per repo by the install-plugins skill, never here.
#
# Enable/disable state is NOT here: dot_claude/modify_private_settings.json.tmpl owns it and
# disable.sh applies it after this script runs.

# --- Container git config ---
# Only rewrite git URLs inside ephemeral build environments
# (Docker, GitHub Actions, devcontainer/Codespaces), never on a user's host.
if [ -f /.dockerenv ] ||
  [ "${GITHUB_ACTIONS:-}" = "true" ] ||
  [ "${REMOTE_CONTAINERS:-}" = "true" ] ||
  [ -n "${CODESPACES:-}" ] ||
  [ -n "${DEVCONTAINER:-}" ] ||
  [ -f /.devcontainer.json ]; then
  # Force HTTPS for any github SSH URLs declared by plugin marketplaces.
  # Avoids SSH key requirement inside containers. Set through the environment,
  # for this script and its children only: the devcontainer bind mounts
  # ~/.gitconfig read-only, so `git config --global` fails there with
  # "Device or resource busy". Entries follow any the caller already set.
  n="${GIT_CONFIG_COUNT:-0}"
  for from in "git@github.com:" "ssh://git@github.com/" "git://github.com/"; do
    export "GIT_CONFIG_KEY_$n=url.https://github.com/.insteadOf" "GIT_CONFIG_VALUE_$n=$from"
    n=$((n + 1))
  done
  export GIT_CONFIG_COUNT="$n"
fi

# --- Preflight ---
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"
CATALOG="$REPO_ROOT/dot_claude/skills/install-plugins/assets/plugins.json"

for bin in claude jq; do
  if ! command -v "$bin" &>/dev/null; then
    echo "ERROR: '$bin' not found in PATH." >&2
    exit 1
  fi
done
if [ ! -f "$CATALOG" ]; then
  echo "ERROR: plugin catalog not found at $CATALOG" >&2
  exit 1
fi

# --- Marketplaces ---
# Add each distinct marketplace once. Idempotent: re-adding an existing
# marketplace reports it and exits 0.
echo "==> Adding plugin marketplaces"
while read -r source; do
  echo "==> Marketplace: $source"
  claude plugin marketplace add "$source"
done < <(jq -r '[.plugins[] | select(.scope == "user" and .status != "superseded") | .marketplace.source] | unique[]' "$CATALOG")

# --- Plugins ---
# Install every user-scope row except the superseded ones: those name a
# replacement in `superseded_by` and installing them re-adds the duplicate the
# catalog records. A `disabled` row IS installed here, then switched off by
# disable.sh. Ids carry @marketplace so resolution never depends on which
# marketplaces a machine happens to have.
echo "==> Installing user-scope plugins"
while read -r id; do
  echo "==> Plugin: $id"
  claude plugin install "$id"
done < <(jq -r '.plugins[] | select(.scope == "user" and .status != "superseded") | .id' "$CATALOG")

# --- Binaries ---
# Not a plugin: pyright-lsp bridges to this language server, which must be on
# PATH before the plugin can start it.
echo "==> Installing pyright language server"
npm install -g pyright
