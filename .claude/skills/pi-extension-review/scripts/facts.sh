#!/usr/bin/env bash
# Collect the facts for /pi-extension-review into a folder: what pi
# changed for extension authors between a baseline release and the
# newest release, and what each unit uses from the pi API.  A unit is
# one folder of dot_pi/agent/extensions, or one dot_claude/hooks/*/pi.ts,
# which gets the name hook-<folder>.
#
# Usage: facts.sh OUT [BASELINE]
#
# BASELINE is a pi version such as 1.5.0.  Without it, the baseline is
# the version in the name of the newest report in
# dot_pi/agent/docs/extension-reviews/, or else the newest release from
# before the first commit of the oldest unit.
#
# Writes into OUT, and prints summary.txt:
#   summary.txt       the versions, the checks, and one line per unit
#   changelog.md      the changelog sections after the baseline
#   changelog-entries.txt  one line per entry of changelog.md: release,
#                     section and text, with each link cut to its text
#   rules.diff        baseline..newest of the guide (extensions.md and
#                     tui.md) and of the API files
#   changed.txt       the docs and examples that differ from the
#                     baseline, one "status path" line each
#   guide/            the newest release: docs/, examples/extensions/,
#                     CHANGELOG.md, and in api/ the files types.ts,
#                     index.ts and tui-index.ts
#   api/UNIT.txt      the pi names that the unit uses: its imports from
#                     the two pi packages, its events, and its members
#                     of pi, ctx and ctx.ui
#   unknown/UNIT.txt  the lines of api/UNIT.txt whose name is in no API
#                     file of the newest release
#   imports/UNIT.txt  for a hook unit: each file beside pi.ts that it
#                     imports, with the names that it takes from the file
#   units-changed.txt the units that differ from the commit that the
#                     earlier review names, without their tests: every
#                     unit when no earlier review names a commit
#   check/extensions.txt  the output of scripts/check/pi/check.sh
#   check/hooks.txt   the tsc errors of the hook adapters
#
# The upstream repository is a bare clone in ~/.cache/pi-extension-review
# that holds one commit per release tag and no file contents: git gets a
# file when a command needs it.  Both checks read the installed pi, not
# the newest release.  PI_EXTENSION_REVIEW_ROOT and
# PI_EXTENSION_REVIEW_MIRROR replace the repository and the clone, for
# test.sh.
set -euo pipefail

out=${1:?usage: facts.sh OUT [BASELINE]}
base=${2:-}
root=${PI_EXTENSION_REVIEW_ROOT:-$(cd "$(dirname "$0")/../../../.." && pwd)}
extensions=$root/dot_pi/agent/extensions
hooks=$root/dot_claude/hooks
reviews=$root/dot_pi/agent/docs/extension-reviews
mirror=${PI_EXTENSION_REVIEW_MIRROR:-${XDG_CACHE_HOME:-$HOME/.cache}/pi-extension-review/pi.git}
url=https://github.com/earendil-works/pi.git
pkg=packages/coding-agent
rules=("$pkg/docs/extensions.md" "$pkg/docs/tui.md")
api=("$pkg/src/core/extensions/types.ts" "$pkg/src/index.ts" packages/tui/src/index.ts)

mkdir -p "$out"/{guide/api,api,unknown,imports,check}
up() { git -C "$mirror" "$@"; }
has() { up rev-parse -q --verify "$1^{commit}" >/dev/null; }
# Gets the one commit of a release tag.
need() { has "$1" || up fetch -q --depth 1 --filter=blob:none origin "refs/tags/$1:refs/tags/$1" 2>/dev/null; }

if [[ ! -d $mirror ]]; then
  git init -q --bare "$mirror"
  up remote add origin "$url"
  up config remote.origin.promisor true
  up config remote.origin.partialclonefilter blob:none
fi

fetch_note=
if ! versions=$(up ls-remote --tags --refs origin 'v*' 2>/dev/null | sed 's|.*refs/tags/v||'); then
  versions=$(up tag --list 'v*' | sed 's|^v||')
  fetch_note="warning: no answer from $url, so a newer release can be missing"
fi
latest=$(grep -E '^[0-9]+\.[0-9]+\.[0-9]+$' <<<"$versions" | sort -V | tail -1 || true)
if [[ -z $latest ]] || ! need "v$latest"; then
  echo "no release tag from $url" >&2
  exit 2
fi

package=$("$root/scripts/check/pi/package.sh")
installed=$(jq -r .version "$package/package.json")

up show "v$latest:$pkg/CHANGELOG.md" >"$out/guide/CHANGELOG.md"

# The units: "name<TAB>folder or file".
units=()
for index in "$extensions"/*/index.ts; do
  [[ -e $index ]] || continue
  dir=${index%/index.ts}
  units+=("${dir##*/}"$'\t'"$dir")
done
for adapter in "$hooks"/*/pi.ts; do
  [[ -e $adapter ]] || continue
  dir=${adapter%/pi.ts}
  units+=("hook-${dir##*/}"$'\t'"$adapter")
done
((${#units[@]})) || {
  echo "no unit in $extensions or $hooks" >&2
  exit 2
}

# The newest report: <version>.md, or <version>-<n>.md for a later
# review of the same release.
earlier=$(for f in "$reviews"/*.md; do [[ -e $f ]] && basename "$f" .md; done |
  grep -E '^[0-9]+\.[0-9]+\.[0-9]+(-[0-9]+)?$' | sort -V | tail -1 || true)
from=argument
if [[ -z $base && -n $earlier ]]; then
  base=${earlier%-*} from="earlier review"
fi
if [[ -z $base ]]; then
  # No unit can depend on a release from before the first unit.  A
  # release of the same day counts as later: the wider baseline is safe.
  first=$(for unit in "${units[@]}"; do
    git -C "$root" log --diff-filter=A --format=%cs -- "${unit#*$'\t'}" | tail -1
  done | sort | sed -n 1p)
  base=$(awk -v d="$first" '/^## \[/ && $4 < d && !done { gsub(/[][]/, "", $2); print $2; done = 1 }' "$out/guide/CHANGELOG.md")
  from="the release before the first unit, $first"
fi
[[ -n $base ]] || {
  echo "no baseline: give a pi version" >&2
  exit 2
}
need "v$base" || {
  echo "no tag v$base at $url" >&2
  exit 2
}

# The commit of the units in the earlier review: its header says "at
# commit <hash>".  Without one, every unit counts as changed.
since=
if [[ -n $earlier ]]; then
  since=$(grep -oE 'at commit [0-9a-f]{7,40}' "$reviews/$earlier.md" | sed -n '1s/.* //p' || true)
  [[ -n $since ]] && git -C "$root" cat-file -e "$since^{commit}" 2>/dev/null || since=
fi
# changed PATHSPEC...: a path differs from that commit, or has a new file.
changed() {
  [[ -n $since ]] || return 0
  ! git -C "$root" diff --quiet "$since" -- "$@" ||
    [[ -n $(git -C "$root" ls-files --others --exclude-standard -- "$@") ]]
}

# The changelog has the newest release first.
awk -v b="[$base]" '/^## \[/ { on = !done; if ($2 == b) { on = 0; done = 1 } } on' "$out/guide/CHANGELOG.md" >"$out/changelog.md"
# One line per entry: release, section and text.  The release and the
# section stay with an entry that a search finds or a reader gets in parts.
awk -v OFS='\t' '
  /^## \[/ { release = $2; gsub(/[][]/, "", release); section = ""; next }
  /^### / { section = substr($0, 5); next }
  NF { sub(/^- /, ""); print release, section, $0 }
' "$out/changelog.md" | sed -E 's/\[([^]]*)\]\([^)]*\)/\1/g' >"$out/changelog-entries.txt"

up diff "v$base" "v$latest" -- "${rules[@]}" "${api[@]}" >"$out/rules.diff"
up diff --name-status "v$base" "v$latest" -- "$pkg/docs" "$pkg/examples/extensions" |
  sed "s|$pkg/||g" >"$out/changed.txt"

# archive gives packages/coding-agent/docs/...: drop the first two parts.
up archive "v$latest" "$pkg/docs" "$pkg/examples/extensions" ":(exclude)$pkg/docs/images" |
  tar -x -C "$out/guide" --strip-components 2
up show "v$latest:${api[0]}" >"$out/guide/api/types.ts"
up show "v$latest:${api[1]}" >"$out/guide/api/index.ts"
up show "v$latest:${api[2]}" >"$out/guide/api/tui-index.ts"
# shortcut: a word that is anywhere in the three files counts as a
# known name, also in a comment.  Upgrade to the TypeScript compiler
# API when a removed name stays in a comment.
grep -ohE '[A-Za-z_][A-Za-z0-9_]*' "$out"/guide/api/*.ts | sort -u >"$out/api-words.txt"

check=passed
"$root/scripts/check/pi/check.sh" >"$out/check/extensions.txt" 2>&1 || check=FAILED

# The hook adapters with the options of node.tsconfig.json in
# scripts/check/hooks/check.sh.  That script takes 4 minutes, because it
# also checks the mods and runs every hook test.
tsc=-
if compgen -G "$hooks/*/pi.ts" >/dev/null; then
  work=$(mktemp -d)
  trap 'rm -rf "$work"' EXIT
  cat >"$work/tsconfig.json" <<JSON
{
  "compilerOptions": {
    "target": "ES2023",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noEmit": true,
    "skipLibCheck": true,
    "allowImportingTsExtensions": true,
    "typeRoots": ["$root/scripts/check/hooks/node_modules/@types"],
    "types": ["node"],
    "paths": { "@earendil-works/pi-coding-agent": ["$package/dist/index.d.ts"] }
  },
  "include": ["$hooks/*/pi.ts"]
}
JSON
  tsc=passed
  tsc -p "$work/tsconfig.json" >"$out/check/hooks.txt" 2>&1 || tsc=FAILED
fi

# names FILE...: the pi names that the files use, one per line.
# shortcut: reads "import { a, type b as c }", "{ a, b: c } = await
# import()" and "import().a" of the two pi packages, and the variables
# pi and ctx.  Upgrade when a unit uses a namespace import or another
# variable name.
names() {
  local from='"@earendil-works/pi-(?:coding-agent|tui)"'
  {
    {
      rg -oUIN "import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*$from" -r '$1' "$@" || true
      rg -oUIN "\{([^{}]*)\}\s*=\s*(?:await\s+)?import\(\s*$from\s*\)" -r '$1' "$@" || true
    } | tr ',' '\n' | sed -E 's/^[[:space:]]*(type[[:space:]]+)?//; s/[[:space:]:].*//' | sed -n 's/^./import &/p'
    rg -oIN "\bimport\(\s*$from\s*\)\.([A-Za-z_][A-Za-z0-9_]*)" -r 'import $1' "$@" || true
    rg -oUIN '\bpi\.on\(\s*"([a-z_]+)"' -r 'event $1' "$@" || true
    # A call can have type arguments: pi.appendEntry<T>(.
    rg -oIN '\bpi\.([A-Za-z]+)[(<]' -r 'pi.$1' "$@" || true
    rg -oIN '\bpi\.events\b' "$@" || true
    rg -oIN '\bctx\.ui\.[A-Za-z]+' "$@" || true
    rg -oIN '\bctx\.[A-Za-z]+' "$@" || true
  } | sort -u
}

# imports FILE: "file: names" for each file beside FILE that it imports.
# shortcut: reads 'import { a, type b } from "./file"' only.  Upgrade when
# an adapter has a default or a namespace import of such a file.
imports() {
  {
    rg -oUIN 'import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*"(\.[^"]+)"' -r $'\x01$2: $1' "$1" || true
    printf '\001'
  } | tr '\n\001' ' \n' | sed -E 's/[[:space:]]+/ /g; s/^ //; s/,? $//; /^$/d'
}

: >"$out/units-changed.txt"
{
  echo "newest release: $latest"
  if [[ $installed == "$latest" ]]; then
    echo "installed: $installed"
  else
    echo "installed: $installed, so check/ describes $installed, not $latest"
  fi
  echo "baseline: $base ($from)"
  echo "releases after the baseline: $(grep -c '^## \[' "$out/changelog.md" || true)"
  echo "changelog entries: $(wc -l <"$out/changelog-entries.txt" | tr -d ' ')"
  if [[ -n $earlier ]]; then
    note=
    git -C "$root" ls-files --error-unmatch "$reviews/$earlier.md" >/dev/null 2>&1 || note=", not committed"
    echo "earlier review: $reviews/$earlier.md$note"
    echo "reviewed commit: ${since:-unknown, so every unit counts as changed}"
  fi
  echo "commit: $(git -C "$root" rev-parse --short HEAD)"
  if [[ -n $fetch_note ]]; then echo "$fetch_note"; fi
  echo "upstream clone: $mirror"
  echo "check of the extensions: $check"
  echo "tsc of the hook adapters: $tsc"
  echo
  printf 'unit\tsource lines\tpi names\tunknown names\tchanged\n'
  for unit in "${units[@]}"; do
    name=${unit%%$'\t'*} path=${unit#*$'\t'}
    files=("$path")
    if [[ -d $path ]]; then files=("$path"/*.ts); fi

    # What a review reads of the unit: the folder without its tests, or
    # pi.ts and the files beside it that it imports.
    rel=${path#"$root"/}
    parts=("$rel" ":(exclude)$rel/test")
    if [[ ! -d $path ]]; then
      imports "$path" >"$out/imports/$name.txt"
      parts=("$rel")
      while IFS=: read -r file _; do parts+=("${rel%/*}/${file#./}"); done <"$out/imports/$name.txt"
    fi
    mark=-
    if changed "${parts[@]}"; then
      mark=yes
      echo "$name" >>"$out/units-changed.txt"
    fi

    names "${files[@]}" >"$out/api/$name.txt"
    awk 'NR == FNR { known[$0]; next } { n = $NF; sub(/.*\./, "", n); if (!(n in known)) print }' \
      "$out/api-words.txt" "$out/api/$name.txt" >"$out/unknown/$name.txt"
    unknown=$(paste -sd, "$out/unknown/$name.txt")

    printf '%s\t%s\t%s\t%s\t%s\n' "$name" "$(cat "${files[@]}" | wc -l | tr -d ' ')" \
      "$(wc -l <"$out/api/$name.txt" | tr -d ' ')" "${unknown:--}" "$mark"
  done
} | tee "$out/summary.txt"
