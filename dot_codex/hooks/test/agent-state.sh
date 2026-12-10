#!/usr/bin/env bash
# Test for agent-state.sh: runs the hook with a Codex payload on stdin and checks the files that
# the coding-agent-sandbox launcher reads. Run: bash agent-state.sh
set -u

HOOK="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/agent-state.sh"
command -v jq >/dev/null 2>&1 || {
  echo "SKIP no jq on PATH"
  exit 0
}

# Only hexadecimal digits and hyphens pass, as in the launcher's UUID
mark="c0de-$$"
base="/tmp/agent-state/$mark"
trap 'rm -f "$base.state" "$base.session"' EXIT
fail=0
id=019a0000-0000-7000-8000-000000000001

check() { # name, got, wanted
  if [ "$2" = "$3" ]; then echo "ok   $1"; else
    printf 'FAIL %s\n  got:    %s\n  wanted: %s\n' "$1" "$2" "$3"
    fail=1
  fi
}

echo "{\"session_id\":\"$id\"}" | AGENT_EXEC_ID='' sh "$HOOK" working
check "outside the launcher it writes nothing" "$(ls "$base".* 2>/dev/null)" ""

echo "{\"session_id\":\"$id\"}" | AGENT_EXEC_ID=../x sh "$HOOK" working
check "a mark that names another path is refused" "$(ls /tmp/agent-state/../x.* 2>/dev/null)" ""

echo "{\"session_id\":\"$id\"}" | AGENT_EXEC_ID=$mark sh "$HOOK" working
check "a prompt publishes working" "$(cat "$base.state")" working
check "a prompt publishes the session id" "$(cat "$base.session")" "$id"

echo '{}' | AGENT_EXEC_ID=$mark sh "$HOOK" idle
check "the end of a turn publishes idle" "$(cat "$base.state")" idle
check "a payload with no id keeps the id" "$(cat "$base.session")" "$id"

echo '{}' | AGENT_EXEC_ID=$mark sh "$HOOK" end
check "the end of the session removes both files" "$(ls "$base".* 2>/dev/null)" ""

exit "$fail"
