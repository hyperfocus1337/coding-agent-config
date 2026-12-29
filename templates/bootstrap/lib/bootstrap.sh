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

# The git of Ubuntu 24.04 is too old for these hooks. The PPA of the Ubuntu Git maintainers has
# the current release. Its key is in this folder, so apt trusts no key from the network.
install_git() {
  git_runs_config_hooks && return
  local codename keyring=/etc/apt/keyrings/git-core-ppa.asc
  # The Claude Code image is Ubuntu. The Docker check runs on Debian, which the PPA does not have.
  # shellcheck source=/dev/null
  if ! codename=$(. /etc/os-release && [[ "$ID" == ubuntu ]] && echo "$VERSION_CODENAME"); then
    echo "NOTE: not Ubuntu, so git stays as it is and does not run the hooks in ~/.config/git/config."
    return 0
  fi
  [[ $(id -u) == 0 ]] || return 1
  echo "==> Installing a git that runs the hooks in ~/.config/git/config"
  install -D -m 644 "$TOOLS_DIR/../lib/git-core-ppa.asc" "$keyring" || return 1
  echo "deb [signed-by=$keyring] https://ppa.launchpadcontent.net/git-core/ppa/ubuntu $codename main" \
    >/etc/apt/sources.list.d/git-core-ppa.list || return 1
  apt-get update -qq -o Dir::Etc::sourcelist=sources.list.d/git-core-ppa.list \
    -o Dir::Etc::sourceparts=- -o APT::Get::List-Cleanup=0 || return 1
  DEBIAN_FRONTEND=noninteractive apt-get install -yqq --no-install-recommends git >/dev/null || return 1
  hash -r
  git_runs_config_hooks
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
