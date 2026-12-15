#!/usr/bin/env bash
# Exercise the real hook commands in a disposable HOME, without network access.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../../.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export HOME="$tmp" PATH="$tmp/bin:$PATH" GIT_ALLOW_PROTOCOL=file
unset BOOTSTRAP_REEXEC GIT_DIR GIT_WORK_TREE GIT_CONFIG_GLOBAL
mkdir "$tmp/bin"

expect_failure() {
  local error=$1
  shift
  if "$@" >"$tmp/log" 2>&1 || ! grep -Fq "$error" "$tmp/log"; then
    cat "$tmp/log" >&2
    echo "Expected failure containing: $error" >&2
    exit 1
  fi
}

hook=$(jq -er '.hooks.SessionStart[0].hooks[0].command' dot_claude/skills/install-bootstrap/assets/settings.json)
jq -e --arg hook "$hook" '[.hooks.SessionStart[].hooks[].command] == [$hook]' .claude/settings.json >/dev/null
cat >"$tmp/bin/curl" <<'STUB'
#!/usr/bin/env bash
touch "$HOME/requested"
[[ "$2" == https://raw.githubusercontent.com/hyperfocus1337/coding-agent-config/main/templates/bootstrap/claude.sh ]] || exit 1
if [[ $response != empty ]]; then
  echo 'touch "$HOME/executed"'
fi
[[ $response != partial ]] || exit 22
STUB
chmod +x "$tmp/bin/curl"
CLAUDE_CODE_REMOTE=false sh -c "$hook"
test ! -e "$tmp/requested"
export CLAUDE_CODE_REMOTE=true
for response in empty partial; do
  expect_failure "download failed" env response="$response" sh -c "$hook"
  test ! -e "$tmp/executed"
done
response=complete sh -c "$hook"
test -e "$tmp/executed"
echo "ok   hook skips local runs and only executes complete downloads"

repo="$HOME/coding-agent-config"
git init -q "$repo"
expect_failure "expected origin" bash templates/bootstrap/claude.sh
git -C "$repo" remote add origin "file://$tmp/unrelated"
echo keep >"$repo/work"
git -C "$repo" add work
expect_failure "expected origin" bash templates/bootstrap/claude.sh
test "$(cat "$repo/work")" = keep
git -C "$repo" remote set-url --add origin https://github.com/hyperfocus1337/coding-agent-config.git
expect_failure "expected origin" bash templates/bootstrap/claude.sh
mv "$repo" "$tmp/other"
ln -s "$tmp/other" "$repo"
expect_failure "symlink" bash templates/bootstrap/claude.sh
echo "ok   missing, unrelated and ambiguous origins and symlinks are rejected"

# A valid checkout must re-execute the exact revision fetched from main.
mkdir -p "$tmp/upstream/templates/bootstrap" "$tmp/clean"
git init -q -b main "$tmp/upstream"
echo 'echo first' >"$tmp/upstream/templates/bootstrap/claude.sh"
git -C "$tmp/upstream" add .
git -C "$tmp/upstream" -c user.name=test -c user.email=test@example.invalid commit -qm first
export HOME="$tmp/clean"
git config --global "url.file://$tmp/upstream.insteadOf" https://github.com/hyperfocus1337/coding-agent-config.git
bash templates/bootstrap/claude.sh | grep -x first
echo 'echo refreshed' >"$tmp/upstream/templates/bootstrap/claude.sh"
git -C "$tmp/upstream" -c user.name=test -c user.email=test@example.invalid commit -qam refreshed
bash templates/bootstrap/claude.sh | grep -x refreshed
echo "ok   valid checkout refreshes and runs the fetched revision"

mkdir -p "$HOME/.codex/skills/claude-command" "$HOME/.codex/hooks"
for file in AGENTS.md skills/claude-command/SKILL.md hooks/apply-patch.ts hooks/agent-state.sh; do
  echo fixture >"$HOME/.codex/$file"
done
sh dot_codex/modify_hooks.json </dev/null >"$tmp/expected"
hooks="$HOME/.codex/hooks.json"
jq -c . "$tmp/expected" >"$hooks"
bash templates/bootstrap/lib/verify-codex.sh
for mutation in '.hooks.PreToolUse = []' 'del(.hooks.PostToolUse)' '.hooks.Stop[0].hooks[0].command = "true"'; do
  jq "$mutation" "$tmp/expected" >"$hooks"
  expect_failure "Codex hooks" bash templates/bootstrap/lib/verify-codex.sh
done
echo "ok   Codex rejects empty, missing and changed hooks"
