#!/usr/bin/env bash
# Codex Cloud install script for the coding-agent-config environment:
#   bash /workspace/coding-agent-config/templates/web/bootstrap-codex.sh
#
# The environment provides the checkout, npm, uv, python, jq and ~/.local/bin on PATH.
# Run during setup or refresh, before publishing the snapshot. A clean install
# needs the package manager preset and tuf-repo-cdn.sigstore.dev for npm provenance.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/../.."
bin="$HOME/.local/bin"
export PATH="$bin:$PATH"
mkdir -p "$bin"
if ! command -v mise >/dev/null; then
  npm install --global --prefix "$HOME/.local" --no-audit --no-fund mise@2026.12.8
fi

tools="$PWD/templates/web/tools"
export MISE_LOCKED=true MISE_USE_VERSIONS_HOST=false UV_SYSTEM_CERTS=true
# A restored snapshot can already contain every locked tool.
missing=$(mise -C "$tools" ls --missing)
if [[ -n "$missing" ]]; then
  mise -C "$tools" install
fi

# Expose the locked binaries to new shells, preserving unrelated local tools.
paths=$(mise -C "$tools" bin-paths)
while IFS= read -r dir; do
  for exe in "$dir"/*; do
    [[ -f "$exe" && -x "$exe" ]] || continue
    dest="$bin/${exe##*/}"
    if [[ -L "$dest" ]]; then
      [[ $(readlink "$dest") == "$HOME/.local/share/mise/installs/"* ]] || continue
    elif [[ -e "$dest" ]]; then
      continue
    fi
    ln -sfnT "$exe" "$dest"
  done
done <<<"$paths"

# Only deploy the files used by Codex and its shared hooks.
mkdir -p "$HOME/.claude" "$HOME/.agents" "$HOME/.codex/skills" "$HOME/.config"
chezmoi apply --source "$PWD" --destination "$HOME" --exclude scripts \
  --no-tty --error-on-conflict \
  "$HOME/.claude/CLAUDE.md" "$HOME/.claude/rules" "$HOME/.claude/commands" \
  "$HOME/.claude/hooks" "$HOME/.claude/skills" "$HOME/.agents/skills" \
  "$HOME/.codex/AGENTS.md" "$HOME/.codex/skills/claude-command" \
  "$HOME/.codex/hooks" "$HOME/.codex/hooks.json" "$HOME/.config/dcg" "$HOME/.config/vale"

# The manifest installer uses yq to check for upstream changes.
if ! command -v yq >/dev/null; then
  case $(uname -m) in
    x86_64)
      arch=amd64
      checksum=6e92be74575f4a03255b0aff9f7fcba37071a26c955387d4f62ca21ed4e190e9
      ;;
    aarch64)
      arch=arm64
      checksum=69d0349df0e6b6bcedc7261d4672c09169505fbbbce277e4a20dcec8ee7580e9
      ;;
    *)
      echo "Unsupported architecture for yq: $(uname -m)" >&2
      exit 1
      ;;
  esac
  yq_tmp=$(mktemp)
  trap 'unlink "$yq_tmp"' EXIT
  curl -fsSL "https://github.com/mikefarah/yq/releases/download/v4.55.1/yq_linux_$arch" -o "$yq_tmp"
  echo "$checksum  $yq_tmp" | sha256sum -c -
  install -m 755 "$yq_tmp" "$bin/yq"
fi
if ! command -v apm >/dev/null; then
  uv tool install --system-certs apm-cli==0.40.3
fi
bash scripts/extensions/apm/install.sh

echo "==> Checking Codex instructions, hooks, skills and tools"
test -s "$HOME/.codex/AGENTS.md"
test -f "$HOME/.codex/skills/claude-command/SKILL.md"
test -d "$HOME/.agents/skills"
yq -r '.dependencies.apm[].git' apm.yml | while read -r skill; do
  if [[ ! -s "$HOME/.agents/skills/${skill##*/}/SKILL.md" ]]; then
    echo "Missing skill: $skill" >&2
    exit 1
  fi
done
jq -e '.hooks.PreToolUse and .hooks.PostToolUse' "$HOME/.codex/hooks.json" >/dev/null
node -e 'if (!process.features.typescript) process.exit(1)'
dcg --version 2>/dev/null
pnpm --version
oxfmt --version
