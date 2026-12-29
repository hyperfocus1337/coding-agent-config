#!/usr/bin/env bash
# Set the templates/bootstrap/tools/mise.toml pins to the host versions: each tool that the
# mise config in the chezmoi source also pins (mise-bump bumps it each month), and
# chezmoi from `chezmoi --version`. Then lock in the newest lockfile format. Review and commit the
# change yourself, and push it as a pull request: .github/workflows/bootstrap.yml tests the pins
# with check.sh before they reach main, where cloud sessions read them.
# With --check it only prints the pins that differ from the host, and changes nothing.
# Test: bash scripts/cloud/test/bump.sh
set -euo pipefail

check=0
[[ "${1:-}" == --check ]] && check=1

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
TOOLS="$REPO/templates/bootstrap/tools"

# --- Host versions ---
# Each tool in mise.toml that the host config also pins, with chezmoi from
# `chezmoi --version`. A tool the host does not pin keeps its cloud pin.
# The deployed copy, not `chezmoi source-path`: chezmoi runs --check inside an apply, where a
# second chezmoi that reads the source state waits for the state lock and fails.
host_config="$HOME/.config/mise/config.toml"
host_keys="$(yq -p toml -oy '.tools | keys | .[]' "$host_config")"
# One line for each tool that mise knows: its short name, then its backends. The host installs some
# tools from another backend than the cloud, and the names can differ: aqua:mvdan/sh is shfmt.
registry="$(mise registry --json | yq -p json -oy '.[] | [.short] + .backends | join(" ")')"
# The tool name without its backend and owner, for a tool that is not in the registry:
# github:facebook/pyrefly and pypi:pyrefly are both pyrefly. A scoped npm package and a repository
# with the name cli keep the owner, because the last part alone does not identify the tool.
short() {
  local name="${1##*:}"
  case "$name" in
    @*/* | */cli) echo "$name" ;;
    *) echo "${name##*/}" ;;
  esac
}
# Prints the host key of the same tool as cloud key $1: the same key, else the same tool in the
# registry, else the same name. Prints nothing when the host does not pin the tool.
find_host_key() {
  local key="$1" aliases candidate
  if grep -Fxq -- "$key" <<<"$host_keys"; then
    echo "$key"
    return
  fi
  aliases="$(awk -v key="$key" '{ for (i = 1; i <= NF; i++) if ($i == key) { print; next } }' <<<"$registry" | tr ' ' '\n')"
  if [[ -n "$aliases" ]] && grep -Fx -- "$aliases" <<<"$host_keys"; then return; fi
  while read -r candidate; do
    if [[ "$(short "$candidate")" == "$(short "$key")" ]]; then echo "$candidate"; fi
  done <<<"$host_keys"
}
# A stop halfway must not leave new pins without a lock: the next run would see pins that match.
if [[ "$check" == 0 ]]; then
  backup="$(mktemp -d)"
  cp -R "$TOOLS/." "$backup"
  restore() {
    local code=$?
    if [[ "$code" != 0 ]]; then
      cp -R "$backup/." "$TOOLS"
      echo "cloud-tools-bump: failed, the old pins and lock are back" >&2
    fi
    rm -rf "$backup"
  }
  trap restore EXIT
fi
changed=0
cloud_only=()
while read -r key; do
  if [[ "$key" == chezmoi ]]; then
    new="$(chezmoi --version | sed -n 's/^chezmoi version v\([^,]*\),.*/\1/p')"
  else
    host_key="$(find_host_key "$key")"
    if [[ -z "$host_key" ]]; then
      cloud_only+=("$key")
      continue
    fi
    if [[ "$host_key" == *$'\n'* ]]; then
      echo "cloud-tools-bump: the host pins $key more than once: ${host_key//$'\n'/ }" >&2
      exit 1
    fi
    new="$(yq -p toml -oy ".tools[\"$host_key\"] | (.version // .)" "$host_config")"
  fi
  [[ "$new" =~ ^[0-9]+(\.[0-9]+)*$ ]] || {
    echo "cloud-tools-bump: no host version for $key: '$new'" >&2
    exit 1
  }
  old="$(yq -p toml -oy ".tools[\"$key\"]" "$TOOLS/mise.toml")"
  [[ "$old" == "$new" ]] && continue
  if [[ "$check" == 1 ]]; then
    echo "cloud-pins: $key is $old in the cloud and $new on the host"
    changed=1
    continue
  fi

  # --- Write ---
  # sed keeps the comments that a TOML rewrite would drop. Its pattern matches the
  # current line format only, so stop if it did not match.
  sed -E -i.bak "s#^(\"?)$key(\"?) = \".*\"\$#\1$key\2 = \"$new\"#" "$TOOLS/mise.toml"
  rm "$TOOLS/mise.toml.bak"
  if [[ "$(yq -p toml -oy ".tools[\"$key\"]" "$TOOLS/mise.toml")" != "$new" ]]; then
    echo "cloud-tools-bump: could not write the $key pin in $TOOLS/mise.toml" >&2
    exit 1
  fi
  echo "cloud-tools-bump: $key $old -> $new"
  changed=1
done < <(yq -p toml -oy '.tools | keys | .[]' "$TOOLS/mise.toml")
# Printed on each run, so that a tool that the host pins under an unknown name does not stay behind
# without a message.
if [[ "${#cloud_only[@]}" -gt 0 ]]; then
  echo "cloud-pins: no host pin found, so the cloud pin stays: ${cloud_only[*]}"
fi
if [[ "$changed" == 0 ]]; then
  echo "cloud-tools-bump: the cloud pins match the host"
  exit 0
fi

if [[ "$check" == 1 ]]; then
  echo "cloud-pins: update the cloud pins: cd $REPO && just cloud-tools-bump"
  exit 0
fi

# --- Lock ---
# --upgrade uses the host lockfile format. check.sh tests it with the pinned cloud mise.
# macos-arm64: mise.lock also has the host platform. A lock without it leaves the old version of
# a bumped tool in the file as a second entry.
(cd "$TOOLS" && mise lock --upgrade --platform linux-x64,linux-arm64,macos-arm64)
echo "cloud-tools-bump: locked. Commit to a branch and open a pull request, which tests the pins:"
git -C "$REPO" status --short -- "$TOOLS"
