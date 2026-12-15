#!/usr/bin/env bash
# Compatibility for existing SessionStart hooks that pipe this URL to Bash.
set -euo pipefail
[[ "${CLAUDE_CODE_REMOTE:-}" == true ]] || exit 0
script="$HOME/coding-agent-config/templates/bootstrap/claude.sh"
if [[ -f "$script" ]]; then
  exec bash "$script"
fi
curl -fsSL https://raw.githubusercontent.com/hyperfocus1337/coding-agent-config/main/templates/bootstrap/claude.sh | bash
