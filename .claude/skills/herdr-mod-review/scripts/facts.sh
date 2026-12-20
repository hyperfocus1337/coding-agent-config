#!/usr/bin/env bash
# Collect the facts for /herdr-mod-review into a folder: what Herdr
# changed for mod authors between a baseline release and the newest
# release, and what the installed Herdr says about each mod.
#
# Usage: facts.sh OUT [BASELINE]
#
# BASELINE is a Herdr version such as 0.1.18.  Without it, the baseline
# is the version in the name of the newest report in
# dot_config/herdr-app/docs/mod-reviews/, or else the lowest
# cloned_from.version of the mods.
#
# Writes into OUT, and prints summary.txt:
#   summary.txt       the versions, and one line per mod
#   changelog.md      the changelog sections after the baseline
#   rules.diff        baseline..newest of the guide (AGENTS.md),
#                     herdr.d.ts and the command list
#   gpui-kit.diff     the same for gpui-kit.d.ts, when the baseline has
#                     the file
#   guide/            the newest AGENTS.md, herdr.d.ts, gpui-kit.d.ts
#                     and commands.md
#   clones/MOD.diff   what Herdr changed in the original of a clone
#                     since its cloned_from.version
#   clones/MOD.own.diff  the newest original against the clone: the
#                     lines that the clone changed, and "Only in" for
#                     each file that the clone added
#   check/MOD.txt     the output of herdr-app check, and for a clone
#                     check/MOD.original.txt, the same for its original
#   types/MOD.txt     the tsc errors, without the implicit-any family
#                     (TS7xxx), which untyped mod code always gives
#   commands/MOD.txt  the commands that the mod runs or puts in the
#                     palette, and that the newest release does not list
#
# A FILE.tmpl in a mod is a copy of dot_config/herdr-app/lib/FILE.  The
# commands of that file count for the mod; own.diff does not list it.
#
# The upstream repository is a bare clone without file contents in
# ~/.cache/herdr-mod-review: git gets a file when a diff needs it.
# check/ and types/ read the mods that chezmoi applied, not the source.
# HERDR_MOD_REVIEW_ROOT and HERDR_MOD_REVIEW_MIRROR replace the
# repository and the clone, for test.sh.
set -euo pipefail

out=${1:?usage: facts.sh OUT [BASELINE]}
base=${2:-}
root=${HERDR_MOD_REVIEW_ROOT:-$(cd "$(dirname "$0")/../../../.." && pwd)}
src=$root/dot_config/herdr-app/mods
lib=$root/dot_config/herdr-app/lib
reviews=$root/dot_config/herdr-app/docs/mod-reviews
home=${HERDR_APP_HOME:-$HOME/.config/herdr-app}
mirror=${HERDR_MOD_REVIEW_MIRROR:-${XDG_CACHE_HOME:-$HOME/.cache}/herdr-mod-review/herdr-app.git}
url=https://github.com/herdrdev/herdr-app.git

mkdir -p "$out"/{guide,clones,check,types,commands}
up() { git -C "$mirror" "$@"; }
has() { up rev-parse -q --verify "$1^{commit}" >/dev/null; }

fetch_note=
if [[ ! -d $mirror ]]; then
  mkdir -p "$(dirname "$mirror")"
  git clone -q --bare --filter=blob:none "$url" "$mirror"
elif ! up fetch -q origin '+refs/tags/*:refs/tags/*' 2>/dev/null; then
  fetch_note="warning: no fetch from $url, so a newer release can be missing"
fi

latest=$(up tag --list 'v*' --sort=-v:refname | sed -n 1p)
latest=${latest#v}
installed=$(herdr-app --version | awk '{ print $2 }')

# The newest report: <version>.md, or <version>-<n>.md for a later
# review of the same release.
earlier=$(for f in "$reviews"/*.md; do [[ -e $f ]] && basename "$f" .md; done |
  grep -E '^[0-9]+\.[0-9]+\.[0-9]+(-[0-9]+)?$' | sort -V | tail -1 || true)
from=argument
if [[ -z $base && -n $earlier ]]; then
  base=${earlier%-*} from="earlier review"
fi
if [[ -z $base ]]; then
  base=$(jq -r '.cloned_from.version // empty' "$src"/*/mod.json | sort -V | sed -n 1p)
  from="lowest cloned_from.version"
fi
[[ -n $base ]] || {
  echo "no baseline: give a Herdr version" >&2; exit 2
}
has "v$base" || {
  echo "no tag v$base in $mirror" >&2; exit 2
}

# The changelog has the newest release first.  The awk script reads to
# the end: an early exit kills git with SIGPIPE, and pipefail then stops
# the script.
up show "v$latest:CHANGELOG.md" |
  awk -v b="[$base]" '/^## \[/ { on = !done; if ($2 == b) { on = 0; done = 1 } } on' >"$out/changelog.md"

up diff "v$base" "v$latest" -- defaults/AGENTS.md defaults/herdr.d.ts docs/commands.md >"$out/rules.diff"
if up cat-file -e "v$base:api/gpui-kit.d.ts" 2>/dev/null; then
  up diff "v$base" "v$latest" -- api/gpui-kit.d.ts >"$out/gpui-kit.diff"
fi
for f in defaults/AGENTS.md defaults/herdr.d.ts api/gpui-kit.d.ts docs/commands.md; do
  up show "v$latest:$f" >"$out/guide/${f##*/}" 2>/dev/null || rm -f "$out/guide/${f##*/}"
done

# The commands of the newest release, not of the installed Herdr: the
# generated command list has one "## `name`" heading for each command.
# shellcheck disable=SC2016 # the backticks are text of the heading
sed -n 's/^## `\([a-z_.-]*\)`$/\1/p' "$out/guide/commands.md" 2>/dev/null |
  sort -u >"$out/app-commands.txt" || true
[[ -s $out/app-commands.txt ]] || {
  echo "no command names in docs/commands.md of v$latest" >&2
  exit 2
}

{
  echo "newest release: $latest"
  if [[ $installed == "$latest" ]]; then
    echo "installed: $installed"
  else
    echo "installed: $installed, so check/ and types/ describe $installed, not $latest"
  fi
  echo "baseline: $base ($from)"
  if [[ -n $earlier ]]; then echo "earlier review: $reviews/$earlier.md"; fi
  if [[ -n $fetch_note ]]; then echo "$fetch_note"; fi
  drift=$(chezmoi status "$home/mods" 2>/dev/null || true)
  if [[ -n $drift ]]; then printf 'applied mods that differ from the source:\n%s\n' "$drift"; fi
  echo
  printf 'mod\tclone of\toriginal since then\tcheck\ttypes\tcommands\n'
  for j in "$src"/*/mod.json; do
    dir=${j%/mod.json}
    mod=${dir##*/}

    clone=$(jq -r '.cloned_from // empty | "\(.name) \(.version)"' "$j")
    upstream=-
    if [[ -n $clone ]]; then
      name=${clone% *} ver=${clone#* }
      if ! has "v$ver"; then
        upstream="no tag v$ver"
      else
        up diff "v$ver" "v$latest" -- "defaults/mods/$name" >"$out/clones/$mod.diff"
        if up cat-file -e "v$latest:defaults/mods/$name" 2>/dev/null; then
          upstream="$(grep -c '^diff --git' "$out/clones/$mod.diff" || true) files changed"
          orig=$(mktemp -d)
          up archive "v$latest" "defaults/mods/$name" | tar -x -C "$orig"
          diff -ru -x README.md -x '*.tmpl' -x '.*' -x gpui-kit.d.ts -x jsconfig.json "$orig/defaults/mods/$name" "$dir" >"$out/clones/$mod.own.diff" || true
          rm -rf "$orig"
        else
          upstream="gone in $latest"
        fi
      fi
    fi

    check="not applied" types=-
    if [[ -d $home/mods/$mod ]]; then
      if herdr-app check "$home/mods/$mod" >"$out/check/$mod.txt" 2>&1; then check=passed; else check=FAILED; fi
      if [[ -n $clone && -d $home/mods/${clone% *} ]]; then
        herdr-app check "$home/mods/${clone% *}" >"$out/check/$mod.original.txt" 2>&1 || true
      fi
      warns=$(grep -c WARN "$out/check/$mod.txt" || true)
      [[ $warns == 0 ]] || check+=", $warns warnings"
      if command -v tsc >/dev/null && [[ -e $home/mods/$mod/jsconfig.json ]]; then
        (cd "$home/mods/$mod" && tsc -p jsconfig.json 2>&1 || true) |
          grep 'error TS' | grep -v 'error TS7[0-9][0-9][0-9]' >"$out/types/$mod.txt" || true
        types="$(wc -l <"$out/types/$mod.txt" | tr -d ' ') lines"
      fi
    fi

    # shortcut: only a command name written as a string after run( is
    # found, upgrade when a mod builds command names at run time.
    # A <file>.tmpl of the mod is a copy of lib/<file>: that file is code of the mod too.
    copied=()
    for tm in "$dir"/*.js.tmpl; do
      [[ -e $lib/$(basename "$tm" .tmpl) ]] && copied+=("$lib/$(basename "$tm" .tmpl)")
    done
    {
      rg -oU --no-filename -g '*.js' -r '$1' 'run\(\s*"([a-z_-]+\.[a-z_-]+)"' "$dir" ${copied[@]+"${copied[@]}"} || true
      jq -r '.palette[]?.command' "$j"
    } | sort -u | comm -23 - "$out/app-commands.txt" |
      while read -r c; do
        # <mod>.<command> is a command of a mod, not of the app.
        [[ -d $src/${c%%.*} || -d $home/mods/${c%%.*} ]] || echo "$c"
      done >"$out/commands/$mod.txt"
    unknown=$(tr '\n' ' ' <"$out/commands/$mod.txt")

    printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$mod" "${clone:--}" "$upstream" "$check" "$types" "${unknown:--}"
  done
} | tee "$out/summary.txt"
