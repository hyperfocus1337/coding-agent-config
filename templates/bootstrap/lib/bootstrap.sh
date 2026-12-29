#!/usr/bin/env bash
# Sourced by both cloud entry points and the Docker check after the checkout is available.
MISE_VERSION=2026.12.8
APM_VERSION=0.40.3
TOOLS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../tools" && pwd)"
LOCAL_BIN="$HOME/.local/bin"
export PATH="$LOCAL_BIN:$PATH"
export MISE_LOCKED=true MISE_USE_VERSIONS_HOST=false UV_SYSTEM_CERTS=true

install_mise() {
  if [[ $(mise --version 2>/dev/null) != "$MISE_VERSION "* ]]; then
    npm install --global --prefix "$HOME/.local" --no-audit --no-fund "mise@$MISE_VERSION"
    hash -r
  fi
}

install_apm() {
  if [[ $(apm --version 2>/dev/null) != *" $APM_VERSION" ]]; then
    uv tool install --system-certs "apm-cli==$APM_VERSION"
  fi
}

# mise needs a command named python for its PyPI tools.
ensure_python() {
  if ! command -v python >/dev/null && command -v python3 >/dev/null; then
    ln -s "$(command -v python3)" "$LOCAL_BIN/python"
  fi
}

link_cloud_tools() {
  local paths dir exe dest
  paths=$(mise -C "$TOOLS_DIR" bin-paths)
  while IFS= read -r dir; do
    [[ -n "$dir" ]] || continue
    for exe in "$dir"/*; do
      [[ -f "$exe" && -x "$exe" ]] || continue
      dest="$LOCAL_BIN/${exe##*/}"
      # Refresh even a broken mise link, but leave other files and links alone.
      if [[ -L "$dest" ]]; then
        [[ $(readlink "$dest") == "$HOME/.local/share/mise/installs/"* ]] || continue
      elif [[ -e "$dest" ]]; then
        continue
      fi
      ln -sfnT "$exe" "$dest"
    done
  done <<<"$paths"
  hash -r
}

# An older git ignores the hooks in ~/.config/git/config and shows no error.
git_runs_config_hooks() {
  local dir ok=0
  dir=$(mktemp -d)
  git init -q "$dir"
  GIT_CONFIG_GLOBAL=/dev/null git -C "$dir" -c hook.probe.event=pre-commit -c hook.probe.command=true \
    hook run pre-commit &>/dev/null || ok=1
  rm -rf "$dir"
  return "$ok"
}

# The git from conda reads its own system config, not /etc/gitconfig. Without these keys it misses
# the LFS filters of the image and the CA certificate of a cloud proxy. GIT_SSL_CAINFO still wins.
configure_git() {
  local git ca=/etc/ssl/certs/ca-certificates.crt
  git=$(mise -C "$TOOLS_DIR" which git 2>/dev/null) || return 0
  # mise puts a wrapper script here, which gives each hook and alias the perl and openssl of conda.
  # A postinstall in mise.toml could do this too, but mise then refuses the file without a trust.
  [[ "$git" != */.mise-bins/git ]] || ln -sf ../bin/git "$git"
  "$git" config --system --replace-all include.path /etc/gitconfig '^/etc/gitconfig$'
  [[ ! -f "$ca" ]] || "$git" config --system http.sslCAInfo "$ca"
}

# A command that calls git by its full path, or with another PATH, gets the git of the image, which
# ignores the hooks. dpkg-divert keeps that git, and an apt upgrade does not undo the link.
replace_system_git() {
  local git
  [[ $(id -u) == 0 && -x /usr/bin/git ]] || return 0
  git=$(mise -C "$TOOLS_DIR" which git 2>/dev/null) || return 0
  if [[ ! -L /usr/bin/git ]]; then
    dpkg-divert --quiet --local --rename --divert /usr/bin/git.distrib --add /usr/bin/git || return 1
  fi
  ln -sfn "$git" /usr/bin/git
}

install_cloud_tools() {
  local policy=$1 missing
  mkdir -p "$LOCAL_BIN"
  install_mise
  ensure_python
  missing=$(mise -C "$TOOLS_DIR" ls --missing)
  if [[ -n "$missing" ]]; then
    echo "==> Installing CLI tools with mise"
    # Claude can continue with missing optional tools. The other callers require all tools.
    if ! mise -C "$TOOLS_DIR" install; then
      [[ "$policy" == warn ]] || return 1
      warn "mise install failed; some hook tools may be missing."
    fi
  fi
  mise -C "$TOOLS_DIR" which chezmoi >/dev/null
  mise -C "$TOOLS_DIR" which dcg >/dev/null
  link_cloud_tools
  configure_git
}

verify_cloud_tools() {
  local missing
  missing=$(mise -C "$TOOLS_DIR" ls --missing) || return 1
  if [[ -n "$missing" ]]; then
    echo "Missing cloud tools: $missing" >&2
    return 1
  fi
  node -e 'if (!process.features.typescript) process.exit(1)' || return 1
  dcg --version 2>/dev/null || return 1
  betterleaks --version || return 1
  if ! git_runs_config_hooks; then
    echo "$(command -v git) ignores the hooks in ~/.config/git/config, such as block-secret-commits." >&2
    return 1
  fi
  pnpm --version || return 1
  oxfmt --version || return 1
  yq --version
}

verify_apm_skills() {
  local manifest=$1 skill
  if [[ -e "$HOME/.apm/install-failed" ]]; then
    echo "The last APM install failed." >&2
    return 1
  fi
  yq -r '.dependencies.apm[] | select(has("git")) | .git' "$manifest" | while read -r skill; do
    if [[ ! -s "$HOME/.agents/skills/${skill##*/}/SKILL.md" ]]; then
      echo "Missing skill: $skill" >&2
      return 1
    fi
  done
}
