#!/usr/bin/env bash
# Set the templates/bootstrap/tools/mise.toml pins to the host versions: each tool that the
# mise config in the chezmoi source also pins (mise-bump bumps it each month), and
# chezmoi from `chezmoi --version`. Then lock in the newest lockfile format. Review and commit the
# change yourself, and push it as a pull request: .github/workflows/bootstrap.yml tests the pins
# with check.sh before they reach main, where cloud sessions read them.
# With --check it only prints the pins that differ from the host, and changes nothing.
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
# The tool name without its backend and owner: aqua:oxc-project/oxc/oxlint and npm:oxlint are
# both oxlint. The host installs some tools from another backend than the cloud.
short() {
  local name="${1##*:}"
  echo "${name##*/}"
}
changed=0
while read -r key; do
  if [[ "$key" == chezmoi ]]; then
    new="$(chezmoi --version | sed -n 's/^chezmoi version v\([^,]*\),.*/\1/p')"
  else
    # The host key with the same name. The same key wins over the same short name.
    host_key="$(grep -Fx -- "$key" <<<"$host_keys" || true)"
    if [[ -z "$host_key" ]]; then
      host_key="$(while read -r candidate; do
        if [[ "$(short "$candidate")" == "$(short "$key")" ]]; then echo "$candidate"; fi
      done <<<"$host_keys")"
    fi
    [[ -n "$host_key" ]] || continue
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
  sed -E -i '' "s#^(\"?)$key(\"?) = \".*\"\$#\1$key\2 = \"$new\"#" "$TOOLS/mise.toml"
  if [[ "$(yq -p toml -oy ".tools[\"$key\"]" "$TOOLS/mise.toml")" != "$new" ]]; then
    echo "cloud-tools-bump: could not write the $key pin in $TOOLS/mise.toml" >&2
    exit 1
  fi
  echo "cloud-tools-bump: $key $old -> $new"
  changed=1
done < <(yq -p toml -oy '.tools | keys | .[]' "$TOOLS/mise.toml")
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
