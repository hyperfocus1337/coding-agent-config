#!/usr/bin/env bash
# Check the installed files without running hooks or changing trust settings.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
for file in AGENTS.md skills/claude-command/SKILL.md hooks/apply-patch.ts hooks/agent-state.sh; do
  if [[ ! -s "$HOME/.codex/$file" ]]; then
    echo "Missing or empty: ~/.codex/$file" >&2
    exit 1
  fi
done

# The modifier owns the whole hooks file. Compare parsed JSON so order and spacing of keys do not matter.
if ! sh "$root/dot_codex/modify_hooks.json" </dev/null |
  jq -e --slurpfile installed "$HOME/.codex/hooks.json" '
    $installed == [.] and
    ([.hooks.PreToolUse, .hooks.PostToolUse, .hooks.Stop] |
      all(type == "array" and length > 0 and
          all(.hooks | type == "array" and length > 0 and
              all(.type == "command" and (.command | type == "string" and length > 0)))))
  ' >/dev/null; then
  echo "Codex hooks are missing or differ from dot_codex/modify_hooks.json" >&2
  exit 1
fi
