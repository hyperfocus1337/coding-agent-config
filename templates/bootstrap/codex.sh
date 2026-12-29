#!/usr/bin/env bash
# Codex Cloud supplies this checkout. Run at setup or refresh before publication.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/../.."
# shellcheck source=templates/bootstrap/lib/bootstrap.sh
source templates/bootstrap/lib/bootstrap.sh
install_cloud_tools strict
verify_cloud_tools
install_apm

# Only deploy the files used by Codex and its shared hooks.
mkdir -p "$HOME/.claude" "$HOME/.agents" "$HOME/.codex/skills" "$HOME/.config"
chezmoi apply --source "$PWD" --destination "$HOME" --exclude scripts \
  --no-tty --error-on-conflict \
  "$HOME/.claude/CLAUDE.md" "$HOME/.claude/rules" "$HOME/.claude/commands" \
  "$HOME/.claude/hooks" "$HOME/.claude/skills" "$HOME/.agents/skills" \
  "$HOME/.codex/AGENTS.md" "$HOME/.codex/skills/claude-command" \
  "$HOME/.codex/hooks" "$HOME/.codex/hooks.json" "$HOME/.config/dcg" "$HOME/.config/vale" \
  "$HOME/.config/varlock"

# The selective apply skips the chezmoi script that normally installs the skills.
bash scripts/extensions/apm/install.sh
verify_apm_skills apm.yml

echo "==> Checking Codex instructions and hooks"
bash templates/bootstrap/lib/verify-codex.sh
