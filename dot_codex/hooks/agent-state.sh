#!/bin/sh
# Codex hook: publish the state of this session for the coding-agent-sandbox launcher, which
# holds the Mac awake while Codex works and keeps the session id for a reopened Herdr tab.
# Writes /tmp/agent-state/<AGENT_EXEC_ID>.state and .session, as the Pi extension agent-state
# does. Outside the launcher (no AGENT_EXEC_ID), it does nothing.
#
# Usage: agent-state.sh working|idle|end, with the hook payload on stdin
payload=$(cat)
# The launcher marks each session with a UUID. Anything else would name another path.
case "${AGENT_EXEC_ID:-}" in
  "" | *[!0-9A-Fa-f-]*) exit 0 ;;
esac
base="/tmp/agent-state/$AGENT_EXEC_ID"
if [ "$1" = end ]; then
  rm -f "$base.state" "$base.session"
  exit 0
fi
mkdir -p /tmp/agent-state || exit 0
printf '%s\n' "$1" >"$base.state.tmp" && mv "$base.state.tmp" "$base.state"
id=$(printf '%s' "$payload" | jq -r '.session_id // empty' 2>/dev/null)
if [ -n "$id" ]; then
  printf '%s\n' "$id" >"$base.session.tmp" && mv "$base.session.tmp" "$base.session"
fi
exit 0
