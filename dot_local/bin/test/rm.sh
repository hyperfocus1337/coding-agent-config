#!/usr/bin/env bash
# Test for the rm guard in ../executable_rm. Run: bash rm.sh
# The work directory is in ~/.cache, because the guard does not protect a git repository in
# the temporary directory. A mount point is not tested: the test cannot make one.
# shellcheck disable=SC2016 # The single-quoted sh -c scripts get their values as arguments.
set -u

GUARD="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/executable_rm"
mkdir -p "$HOME/.cache"
work=$(mktemp -d "$HOME/.cache/rm-guard-test.XXXXXX") || exit 1
work=$(cd "$work" && pwd -P) || exit 1
tmp=$(mktemp -d "${TMPDIR:-/tmp}/rm-guard-test.XXXXXX") || exit 1
trap 'RM_GUARD=off sh "$GUARD" -rf "$work" "$tmp"' EXIT
fail=0

check() { # name, expected exit status, path, "kept" or "gone", command...
  local name=$1 want=$2 path=$3 state=$4 got
  shift 4
  "$@" >/dev/null 2>&1
  got=$?
  if [ "$state" = kept ] && [ ! -e "$path" ]; then got="$got, deleted"; fi
  if [ "$state" = gone ] && [ -e "$path" ]; then got="$got, kept"; fi
  if [ "$got" = "$want" ]; then echo "ok   $name"; else
    echo "FAIL $name: got $got, want $want"
    fail=1
  fi
}
repo() { mkdir -p "$1/.git" "$1/src" && touch "$1/src/file"; }

# What the guard lets through.
touch "$work/file"
check "a file without -r" 0 "$work/file" gone sh "$GUARD" "$work/file"
mkdir -p "$work/plain/sub"
check "a plain directory" 0 "$work/plain" gone sh "$GUARD" -rf "$work/plain"
repo "$work/repo"
check "a directory inside a repository" 0 "$work/repo/src" gone sh "$GUARD" -rf "$work/repo/src"
repo "$tmp/repo"
check "a repository in the temporary directory" 0 "$tmp/repo" gone sh "$GUARD" -rf "$tmp/repo"
mkdir -p "$work/target" && ln -s "$work/target" "$work/link"
check "a symlink to a directory" 0 "$work/link" gone sh "$GUARD" -rf "$work/link"

# What the guard refuses, in each spelling of the recursive option.
repo "$work/repo"
for flags in -rf -fr -R --recursive --rec "-f -r"; do
  # shellcheck disable=SC2086 # "-f -r" is two options.
  check "a repository root with $flags" 1 "$work/repo/src/file" kept sh "$GUARD" $flags "$work/repo"
done
check "a repository root after --" 1 "$work/repo/src/file" kept sh "$GUARD" -rf -- "$work/repo"
check "the option after the operand" 1 "$work/repo/src/file" kept sh "$GUARD" "$work/repo" -rf
check "a repository root as ." 1 "$work/repo/src/file" kept sh -c 'cd "$1" && sh "$2" -rf .' _ "$work/repo" "$GUARD"
mkdir -p "$work/other"
check "one refused operand keeps the others" 1 "$work/other" kept sh "$GUARD" -rf "$work/other" "$work/repo"
mkdir -p "$work/home"
check "the home directory" 1 "$work/home" kept env HOME="$work/home" sh "$GUARD" -rf "$work/home"
# A copy of the guard with /Users in the work directory, so that a fault deletes no real repository.
sed "s|/Users|$work/Users|g" "$GUARD" >"$work/users-guard"
group="$work/Users/example/Repositories/acme"
mkdir -p "$group/project/src" "$work/Users/example/other"
for dir in "$group" "${group%/*}" "$work/Users/example" "$work/Users"; do
  check "the protected directory ${dir#"$work"}" 1 "$group/project/src" kept sh "$work/users-guard" -rf "$dir"
done
check "a directory below a group" 0 "$group/project" gone sh "$work/users-guard" -rf "$group/project"
check "another directory in a home" 0 "$work/Users/example/other" gone sh "$work/users-guard" -rf "$work/Users/example/other"
check "RM_GUARD=off" 0 "$work/other" gone env RM_GUARD=off sh "$GUARD" -rf "$work/other"

# The fault this guard exists for: a failed mktemp leaves the repository as the work folder,
# and the exit trap of the script deletes it.
mkdir -p "$work/bin" && cp "$GUARD" "$work/bin/rm" && chmod +x "$work/bin/rm"
cat >"$work/repo/example.test.sh" <<'EOF'
WORK=$(cd "$(mktemp -d -t example-test 2>/dev/null)" && pwd -P)
trap 'rm -rf "$WORK"' EXIT
EOF
check "a script whose trap deletes the repository" 0 "$work/repo/src/file" kept \
  env PATH="$work/bin:$PATH" bash -c 'cd "$1" && bash example.test.sh' _ "$work/repo"

exit "$fail"
