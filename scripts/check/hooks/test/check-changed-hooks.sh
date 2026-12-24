#!/usr/bin/env bash
# Self-check of check-changed-hooks.sh in a throwaway repository: a changed hook runs its test and
# the test that imports it, a failure exits 2, the stop after that only reports, and a pass is not
# repeated until the code changes.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "${WORK}"' EXIT
cd "${WORK}"
git init -q
mkdir -p scripts/check/hooks dot_claude/hooks/a/test dot_claude/hooks/b/test dot_claude/hooks/c/test
cp "${HERE}/../check-changed-hooks.sh" scripts/check/hooks/
echo 'console.log("a ran"); process.exit(1);' >dot_claude/hooks/a/test/check.ts
# Each fake test fails, so each test that runs shows as a FAILED line.
printf '// imports "../../a/core.ts"\nprocess.exit(1);\n' >dot_claude/hooks/b/test/check.ts
echo 'process.exit(1);' >dot_claude/hooks/c/test/check.ts
git add -A
git -c user.name=example -c user.email=example@example.com -c core.hooksPath=/dev/null commit -qm seed

run() { echo "$1" | scripts/check/hooks/check-changed-hooks.sh; }
[[ "$(run '{}' 2>&1)" == "" ]] || {
  echo "FAIL: no change runs no test"
  exit 1
}
echo 'x' >dot_claude/hooks/a/core.ts
set +e
out="$(run '{"stop_hook_active":false}' 2>&1)"
status=$?
set -e
[[ $status == 2 ]] || {
  echo "FAIL: exit $status, not 2"
  exit 1
}
[[ $out == *"FAILED: dot_claude/hooks/a/test/check.ts"*"a ran"* ]] || {
  echo "FAIL: a: $out"
  exit 1
}
[[ $out == *"FAILED: dot_claude/hooks/b/test/check.ts"* ]] || {
  echo "FAIL: b imports a but did not run: $out"
  exit 1
}
[[ $out != *"dot_claude/hooks/c/"* ]] || {
  echo "FAIL: c ran without a change: $out"
  exit 1
}
out="$(run '{"stop_hook_active":true}')"
[[ $(jq -r .systemMessage <<<"$out") == *"FAILED: dot_claude/hooks/a/test/check.ts"* ]] ||
  {
    echo "FAIL: report-only stop: $out"
    exit 1
  }

# A test that passes and counts its runs in a file outside the hook folders.
rm dot_claude/hooks/a/core.ts
mkdir -p dot_claude/hooks/d/test
echo 'require("fs").appendFileSync("../../../runs", "x");' >dot_claude/hooks/d/test/check.ts
runs() {
  run '{}' || {
    echo "FAIL: $2: exit $?"
    exit 1
  }
  [[ $(cat runs 2>/dev/null) == "$1" ]] || {
    echo "FAIL: $2"
    exit 1
  }
}
runs x "a new hook runs its test"
runs x "a passed test does not run again"
echo 'x' >dot_claude/hooks/d/README.md
runs x "a Markdown change runs no test"
echo 'x' >dot_claude/hooks/d/core.ts
runs xx "a new file runs the test again"
echo 'y' >dot_claude/hooks/d/core.ts
runs xxx "a changed untracked file runs the test again"
echo "all pass"
