#!/usr/bin/env bash
# Test for ../bump.sh: runs a copy in a scratch repository with a scratch home. mise and chezmoi
# are stubs, so it needs no network. Run: bash scripts/cloud/test/bump.sh
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# The real yq: a mise shim does not work with the scratch home.
yq="$(mise which yq 2>/dev/null || command -v yq)" || {
  echo "SKIP no yq on PATH"
  exit 0
}
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
tools="$tmp/repo/templates/bootstrap/tools"
mkdir -p "$tmp/bin" "$tmp/home/.config/mise" "$tmp/repo/scripts/cloud" "$tools"
cp "$HERE/../bump.sh" "$tmp/repo/scripts/cloud/"
git init -q "$tmp/repo"
ln -s "$yq" "$tmp/bin/yq"
cat >"$tmp/bin/chezmoi" <<'EOF'
#!/bin/sh
echo "chezmoi version v2.0.0, commit example"
EOF
cat >"$tmp/bin/mise" <<'EOF'
#!/bin/sh
case "$1" in
  registry) echo '[{"short": "shfmt", "backends": ["aqua:mvdan/sh"]},
    {"short": "ast-grep", "backends": ["aqua:ast-grep/ast-grep", "pypi:ast-grep-cli"]}]' ;;
  lock) echo new >mise.lock; exit "${LOCK_EXIT:-0}" ;;
esac
EOF
chmod +x "$tmp/bin/chezmoi" "$tmp/bin/mise"
export HOME="$tmp/home" PATH="$tmp/bin:$PATH"

cat >"$HOME/.config/mise/config.toml" <<'EOF'
[tools]
shfmt = "3.2.0"
"pypi:ast-grep-cli" = "0.2.0"
"pypi:pyrefly" = { version = "1.2.0", with = ["example"] }
"npm:@example/cli" = "9.9.9"
EOF
cat >"$tools/mise.toml" <<'EOF'
[tools]
chezmoi = "1.0.0"
# A comment that stays.
"aqua:mvdan/sh" = "3.1.0"
"aqua:ast-grep/ast-grep" = "0.1.0"
"github:facebook/pyrefly" = "1.1.0"
"npm:@acme/cli" = "0.0.1"
EOF
echo old >"$tools/mise.lock"
cp "$tools/mise.toml" "$tmp/before.toml"

fail=0
check() { # name, expected, actual
  if [[ "$2" == "$3" ]]; then echo "ok   $1"; else
    printf 'FAIL %s\n  expected: %s\n  actual:   %s\n' "$1" "$2" "$3"
    fail=1
  fi
}
bump() { "$tmp/repo/scripts/cloud/bump.sh" "$@" 2>&1; }

out="$(bump --check)"
check "--check finds each tool that differs" 4 "$(grep -c ' in the cloud and ' <<<"$out")"
check "--check names the tool with no host pin" 1 "$(grep -c 'the cloud pin stays: npm:@acme/cli$' <<<"$out")"
check "--check changes nothing" "$(cat "$tmp/before.toml")" "$(cat "$tools/mise.toml")"

code=0
LOCK_EXIT=1 bump >/dev/null || code=$?
check "a failed lock fails the bump" 1 "$code"
check "a failed lock restores the pins" "$(cat "$tmp/before.toml")" "$(cat "$tools/mise.toml")"
check "a failed lock restores the lock" old "$(cat "$tools/mise.lock")"

bump >/dev/null
check "the bump sets the host versions" '[tools]
chezmoi = "2.0.0"
# A comment that stays.
"aqua:mvdan/sh" = "3.2.0"
"aqua:ast-grep/ast-grep" = "0.2.0"
"github:facebook/pyrefly" = "1.2.0"
"npm:@acme/cli" = "0.0.1"' "$(cat "$tools/mise.toml")"
check "the bump locks" new "$(cat "$tools/mise.lock")"
check "a second run finds no difference" 1 "$(bump | grep -c 'the cloud pins match the host')"
exit "$fail"
