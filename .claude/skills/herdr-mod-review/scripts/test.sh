#!/usr/bin/env bash
# Self-check of facts.sh on a fake upstream repository with the releases
# 0.1.0 and 0.2.0, two fake mods and stubs of herdr-app and tsc.  The mod
# my-spaces is a clone of the shipped spaces mod at 0.1.0 and runs one
# command that 0.2.0 does not list; the mod plain is not applied and has
# a copy of a lib file, which runs one more such command.  The
# installed Herdr is 0.1.0, which still lists that command.
#
# Usage: .claude/skills/herdr-mod-review/scripts/test.sh
# shellcheck disable=SC2016 # the backticks are text of the headings
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
t=$(mktemp -d)
trap 'rm -rf "$t"' EXIT

commit() { git -C "$1" add -A && git -C "$1" -c user.name=t -c user.email=t@t commit -qm "$2" && git -C "$1" tag "$2"; }

u=$t/upstream
mkdir -p "$u"/{defaults/mods/spaces,docs,api}
git -C "$u" init -q
printf '# Changelog\n\n## [0.1.0] - 2026-01-01\n- first\n' >"$u/CHANGELOG.md"
echo 'rule a' >"$u/defaults/AGENTS.md"
echo 'export function gone(): null;' >"$u/defaults/herdr.d.ts"
printf '%s\n' '# Commands' '## `space.gone`' '## `space.select`' >"$u/docs/commands.md"
echo 'old' >"$u/defaults/mods/spaces/main.js"
commit "$u" v0.1.0
printf '# Changelog\n\n## [0.2.0] - 2026-02-01\n- second\n\n## [0.1.0] - 2026-01-01\n- first\n' >"$u/CHANGELOG.md"
echo 'rule b' >>"$u/defaults/AGENTS.md"
echo 'new' >"$u/defaults/mods/spaces/main.js"
printf '%s\n' '# Commands' '## `space.select`' '## `mod.open`' >"$u/docs/commands.md"
echo 'declare module "gpui-kit" {}' >"$u/api/gpui-kit.d.ts"
commit "$u" v0.2.0
git clone -q --bare "$u" "$t/mirror.git"

m=$t/root/dot_config/herdr-app/mods
mkdir -p "$m"/{my-spaces,plain} "$t/home/mods"/{my-spaces,spaces} "$t/bin"
echo '// own file' >"$m/my-spaces/extra.js"
echo '{"cloned_from":{"name":"spaces","version":"0.1.0"}}' >"$m/my-spaces/mod.json"
printf 'run("space.select");\nrun(\n  "space.gone");\nrun("my-spaces.up");\nrun("nomod.x");\n' >"$m/my-spaces/main.js"
echo '{"palette":[{"command":"mod.open"},{"command":"tab.gone"}]}' >"$m/plain/mod.json"
echo '{}' >"$t/home/mods/my-spaces/jsconfig.json"
mkdir -p "$t/root/dot_config/herdr-app/lib"
echo 'run("pane.gone");' >"$t/root/dot_config/herdr-app/lib/shared.js"
echo '{{- include "dot_config/herdr-app/lib/shared.js" -}}' >"$m/plain/shared.js.tmpl"

cat >"$t/bin/herdr-app" <<'EOF'
#!/usr/bin/env bash
case $1 in
  --version) echo "herdr-app 0.1.0" ;;
  commands) echo '[{"name":"space.gone"},{"name":"space.select"}]' ;;
  check) echo "check passed: $2" && echo "WARN  check: mod called hc; it runs for real" ;;
esac
EOF
cat >"$t/bin/tsc" <<'EOF'
#!/usr/bin/env bash
echo "main.js(1,1): error TS7006: Parameter 'x' implicitly has an 'any' type."
echo "main.js(2,1): error TS2305: Module '\"herdr\"' has no exported member 'gone'."
exit 2
EOF
chmod +x "$t/bin/herdr-app" "$t/bin/tsc"

export PATH=$t/bin:$PATH HERDR_MOD_REVIEW_ROOT=$t/root HERDR_MOD_REVIEW_MIRROR=$t/mirror.git HERDR_APP_HOME=$t/home

fail=0
is() { # is WHAT GOT WANT
  if [[ $2 == "$3" ]]; then echo "ok   $1"; else
    echo "FAIL $1: got '$2', want '$3'"
    fail=1
  fi
}
row() { grep "^$1	" "$2/summary.txt" || true; }

o=$t/out
"$here/facts.sh" "$o" >/dev/null
is "baseline from the clone" "$(grep '^baseline' "$o/summary.txt")" "baseline: 0.1.0 (lowest cloned_from.version)"
is "changelog after the baseline" "$(grep -c -e second -e first "$o/changelog.md")" 1
is "new rule in the diff" "$(grep -c '^+rule b' "$o/rules.diff")" 1
is "no gpui-kit diff without a baseline file" "$([[ -e $o/gpui-kit.diff ]] && echo yes || echo no)" no
is "newest gpui-kit.d.ts" "$(cat "$o/guide/gpui-kit.d.ts")" 'declare module "gpui-kit" {}'
is "original of the clone changed" "$(grep -c '^+new' "$o/clones/my-spaces.diff")" 1
is "own lines of the clone" "$(grep -c -e '^-new' -e '^+run("nomod.x");' -e '^Only in .*: extra.js' "$o/clones/my-spaces.own.diff")" 3
is "check of the original" "$(grep -c 'mods/spaces$' "$o/check/my-spaces.original.txt")" 1
is "installed version differs" "$(grep '^installed' "$o/summary.txt")" "installed: 0.1.0, so check/ and types/ describe 0.1.0, not 0.2.0"
is "removed command in the diff" "$(grep -c '^-## .space.gone.$' "$o/rules.diff")" 1
is "unknown commands" "$(tr '\n' ' ' <"$o/commands/my-spaces.txt")" "nomod.x space.gone "
is "type errors without TS7xxx" "$(grep -c 'error TS' "$o/types/my-spaces.txt")" 1
is "row of the clone" "$(row my-spaces "$o")" "my-spaces	spaces 0.1.0	1 files changed	passed, 1 warnings	1 lines	nomod.x space.gone "
is "row of a mod that is not applied" "$(row plain "$o")" "plain	-	-	not applied	-	pane.gone tab.gone "

mkdir -p "$t/root/dot_config/herdr-app/docs/mod-reviews"
touch "$t/root/dot_config/herdr-app/docs/mod-reviews"/{0.1.0,0.2.0,0.2.0-2}.md
"$here/facts.sh" "$o-2" >/dev/null
is "baseline from the newest report" "$(grep '^baseline' "$o-2/summary.txt")" "baseline: 0.2.0 (earlier review)"
is "newest report" "$(grep -c '0.2.0-2.md$' "$o-2/summary.txt")" 1
is "empty changelog at the newest release" "$(wc -c <"$o-2/changelog.md" | tr -d ' ')" 0

"$here/facts.sh" "$o-3" 0.3.0 >/dev/null 2>&1 && code=0 || code=$?
is "unknown baseline fails" "$code" 2

exit $fail
