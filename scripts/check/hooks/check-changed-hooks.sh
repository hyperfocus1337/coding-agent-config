#!/usr/bin/env bash
# Claude Code Stop hook of this repository, set in .claude/settings.json. Runs the test/check.ts
# of each hook folder with uncommitted changes, and of each hook whose test imports such a folder,
# such as toggle-hook. Exit 2 sends the failures to the agent. On the stop after that
# (stop_hook_active), it only reports them, so the agent can end the turn. `just hooks-check`
# runs the full check, with tsc and claude plugin validate.
#
# The tests run in parallel. After a pass, the script stores a hash of the uncommitted changes, and
# it runs no test until that hash changes. Markdown does not count, because no test reads the docs.
# shortcut: one hash for all hooks, so a change in one folder reruns the tests of each changed
# folder, and an upgrade of a tool such as Vale reruns none; hash each folder when that costs too much.
set -uo pipefail

active="$(jq -r '.stop_hook_active // false' 2>/dev/null)"
cd "$(dirname "${BASH_SOURCE[0]}")/../../.." || exit 0
command -v node >/dev/null || exit 0

dirs=()
codex=0
# Adds a hook folder once, when it has a test.
add() {
  case " ${dirs[*]-} " in *" $1 "*) return ;; esac
  [[ -f $1/test/check.ts ]] && dirs+=("$1")
}
changed="$({
  git diff --name-only HEAD
  git ls-files --others --exclude-standard
} | sort -u)"
# A while-read loop, not mapfile, because macOS ships bash 3.2.
while IFS= read -r path; do
  case $path in
    *.md) continue ;;
    dot_claude/hooks/*/*) rest=${path#dot_claude/hooks/} dir=dot_claude/hooks/${rest%%/*} ;;
    dot_config/git/hooks/*/*) rest=${path#dot_config/git/hooks/} dir=dot_config/git/hooks/${rest%%/*} ;;
    dot_codex/hooks/*)
      codex=1
      continue
      ;;
    *) continue ;;
  esac
  add "$dir"
  while IFS= read -r test; do add "${test%/test/*}"; done < <(
    grep -lF "../../${dir##*/}/" dot_claude/hooks/*/test/*.ts dot_config/git/hooks/*/test/*.ts 2>/dev/null
  )
done <<<"$changed"
((${#dirs[@]} || codex)) || exit 0

# The tests also read dot_config/vale and dot_codex, so the hash holds all of both. It is taken
# before the tests, so an edit during the run gives a new hash.
code=(dot_claude/hooks dot_config dot_codex ':(exclude,glob)**/*.md')
hash="$({
  git rev-parse HEAD
  git diff --binary HEAD -- "${code[@]}"
  git ls-files --others --exclude-standard -- "${code[@]}"
  git ls-files --others --exclude-standard -- "${code[@]}" | git hash-object --stdin-paths
} | git hash-object --stdin)"
passed="$(git rev-parse --git-path hook-tests-passed)"
[[ -f $passed && $(<"$passed") == "$hash" ]] && exit 0

work="$(mktemp -d)" || exit 0
trap 'rm -rf "$work"' EXIT
# Runs one test in the background; a failure leaves a report in $work.
run() {
  local name="$1/$2" out
  out="$(cd "$1" && node "$2" 2>&1)" ||
    printf 'FAILED: %s\n%s\n' "$name" "$(tail -n 30 <<<"$out")" >"$work/${name//\//-}"
}
for dir in ${dirs[@]+"${dirs[@]}"}; do run "$dir" test/check.ts & done
((codex)) && run dot_codex/hooks test/apply-patch.ts &
wait
report="$(cat "$work"/* 2>/dev/null)"
if [[ -z $report ]]; then
  printf '%s\n' "$hash" >"$passed"
  exit 0
fi
if [[ $active == true ]]; then
  jq -n --arg m "Hook tests still fail:"$'\n'"$report" '{systemMessage: $m}'
  exit 0
fi
printf 'Hook tests failed. Fix them, rerun the failed test, then stop.\n%s\n' "$report" >&2
exit 2
