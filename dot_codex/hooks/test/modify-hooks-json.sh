#!/usr/bin/env bash
# Test for modify_hooks.json: runs the chezmoi modify script with a current
# hooks.json on stdin. Run: bash modify-hooks-json.sh
set -u

SCRIPT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)/modify_hooks.json"
command -v jq >/dev/null 2>&1 || {
  echo "SKIP no jq on PATH"; exit 0
}

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
fail=0

# A current file with a hook that another tool added, and a stale hook that the repo dropped.
current='{"hooks":{
  "Stop":[{"hooks":[{"type":"command","command":"/Users/x/.acme/hooks/stop.sh","timeout":5}]}],
  "PreToolUse":[{"hooks":[{"type":"command","command":"bash old.sh"}]}]
}}'

check() { # name, jq expression that must be true
  if jq -e "$2" "$tmp/out" >/dev/null; then echo "ok   $1"; else
    echo "FAIL $1"
    fail=1
  fi
}

printf '%s' "$current" | sh "$SCRIPT" >"$tmp/out"
check "drops hooks of other tools" '[.. | .command? // empty | select(test("acme|old.sh"))] == []'
check "keeps repo hooks" '.hooks.Stop | length == 1'

sh "$SCRIPT" </dev/null >"$tmp/out"
check "empty stdin gives repo hooks" '.hooks | keys == ["Interrupt","PostToolUse","PreToolUse","SessionEnd","SessionStart","Stop","UserPromptSubmit"]'
check "agent-state follows each turn" '[.hooks[][].hooks[].command | select(test("agent-state.sh"))] | length == 4'

exit "$fail"
