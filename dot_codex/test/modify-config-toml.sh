#!/usr/bin/env bash
# Test for modify_private_config.toml: runs the chezmoi modify script with a
# current config.toml on stdin. Run: bash modify-config-toml.sh
# shellcheck disable=SC2016 # check() evals its single-quoted command later.
set -u

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SCRIPT="$REPO/dot_codex/modify_private_config.toml"
command -v uv >/dev/null 2>&1 || {
  echo "SKIP no uv on PATH"
  exit 0
}

in=$(mktemp)
out=$(mktemp)
src=$(mktemp -d) # stands in for the chezmoi source dir that holds .envrc
trap 'rm -rf "$in" "$out" "$src"' EXIT
fail=0

run() { env -u XDG_DATA_HOME CHEZMOI_SOURCE_DIR="$src" uv run --quiet --script "$SCRIPT"; }
check() { # name, command that must succeed
  if eval "$2" >/dev/null; then echo "ok   $1"; else
    echo "FAIL $1"
    fail=1
  fi
}

# A current file as Codex and cmux write it on the host: a /model change, a
# literal string, cmux marker comments, and hooks.state tables split by [tui].
cat >"$in" <<'EOF'
model = "drift-model"
model_reasoning_effort = "low"
web_search = "cached"

notify = ["a", "turn-ended"]

[mcp_servers.context7]
args = ["old"]

[shell_environment_policy.set]
SERVICES = '{"browser":"x"}'

[features]
# cmux-codex-hooks-feature-1 begin
hooks = true
# cmux-codex-hooks-feature-1 end
js_repl = false

[desktop]
followUpQueueMode = "queue"

[hooks.state]

[hooks.state."/a:stop:0:0"]
trusted_hash = "sha256:abc"

[tui]
screen_reader_detection_done = true

# cmux-codex-hook-trust-1 begin
[hooks.state."/a:stop:1:0"]
trusted_hash = "sha256:def"
# cmux-codex-hook-trust-1 end
EOF
run <"$in" >"$out"
check "keeps current model" 'rg -qx "model = \"drift-model\"" "$out" && rg -qx "model_reasoning_effort = \"high\"" "$out"'
check "url replaces stdio keys" 'python3 -c '\''import sys, tomllib; c = tomllib.load(open(sys.argv[1], "rb"))["mcp_servers"]["context7"]; assert c == {"url": "https://mcp.context7.com/mcp"}'\'' "$out"'
check "adds key at end of table" 'rg -A1 -x "js_repl = false" "$out" | rg -qx "memories = true"'
check "live web search stays at root" 'python3 -c '\''import sys, tomllib; assert tomllib.load(open(sys.argv[1], "rb"))["web_search"] == "live"'\'' "$out"'
check "chat folder in XDG data dir" 'rg -A2 -x "\[desktop\]" "$out" | rg -qxF "projectlessWorkspaceRoot = \"$HOME/.local/share/codex/chats\"" && rg -qx "followUpQueueMode = \"queue\"" "$out"'
check "changes only repo keys" '[ "$(diff "$in" "$out" | rg -c "^[<>]")" = 8 ]'
check "keeps cmux markers" 'rg -qx "# cmux-codex-hook-trust-1 end" "$out" && rg -qx "# cmux-codex-hooks-feature-1 end" "$out"'
check "keeps literal string" 'rg -qxF "SERVICES = '"'"'{\"browser\":\"x\"}'"'"'" "$out"'
check "keeps table order" '[ "$(rg -n -x "\[tui\]" "$out" | cut -d: -f1)" -lt "$(rg -n -F "[hooks.state.\"/a:stop:1:0\"]" "$out" | cut -d: -f1)" ]'
check "second apply changes nothing" 'run <"$out" | diff -q "$out" -'

run </dev/null >"$out"
check "empty stdin gives repo keys only" '! rg -q "tui|projects" "$out" && rg -qx "\[mcp_servers.context7\]" "$out"'
check "new config has live web search at root" 'python3 -c '\''import sys, tomllib; assert tomllib.load(open(sys.argv[1], "rb"))["web_search"] == "live"'\'' "$out"'

# Context7 API key: none keeps the current key, else .envrc wins. A stdio env key moves to
# the header.
printf '[mcp_servers.context7]\ncommand = "npx"\n\n[mcp_servers.context7.env]\nCONTEXT7_API_KEY = "old-key"\n' >"$in"
run <"$in" >"$out"
check "stdio key moves to header" 'python3 -c '\''import sys, tomllib; c = tomllib.load(open(sys.argv[1], "rb"))["mcp_servers"]["context7"]; assert c == {"url": "https://mcp.context7.com/mcp", "http_headers": {"Authorization": "Bearer old-key"}}'\'' "$out"'
cp "$out" "$in"
run <"$in" >"$out"
check "no key keeps current header" 'python3 -c '\''import sys, tomllib; c = tomllib.load(open(sys.argv[1], "rb"))["mcp_servers"]["context7"]; assert c["http_headers"]["Authorization"] == "Bearer old-key"'\'' "$out"'
printf 'export CONTEXT7_API_KEY="envrc-key"\n' >"$src/.envrc"
run <"$in" >"$out"
check "key from .envrc" 'python3 -c '\''import sys, tomllib; c = tomllib.load(open(sys.argv[1], "rb"))["mcp_servers"]["context7"]; assert c["http_headers"]["Authorization"] == "Bearer envrc-key"'\'' "$out"'

# PreToolUse: this repo's groups 0 and 1 turn on, a cmux group and another
# event stay off, and the trusted_hash stays.
hooks="$HOME/.codex/hooks.json"
cat >"$in" <<EOF
[hooks.state."$hooks:pre_tool_use:0:0"]
trusted_hash = "sha256:a"
enabled = false

[hooks.state."$hooks:pre_tool_use:1:0"]
enabled = false

[hooks.state."$hooks:pre_tool_use:2:0"]
enabled = false

[hooks.state."$hooks:post_tool_use:0:0"]
enabled = false
EOF
run <"$in" >"$out"
check "turns on repo PreToolUse hooks" '[ "$(rg -c "enabled = false" "$out")" = 2 ] && rg -A2 -F "pre_tool_use:0:0\"]" "$out" | rg -qx "trusted_hash = \"sha256:a\""'
check "keeps cmux PreToolUse off" 'rg -A1 -F "pre_tool_use:2:0\"]" "$out" | rg -qx "enabled = false"'
check "keeps other events off" 'rg -A1 -F "post_tool_use:0:0\"]" "$out" | rg -qx "enabled = false"'

exit "$fail"
