#!/usr/bin/env bash
# Set the templates/web/mise.toml pins to the host versions: each tool that the
# mise config in the chezmoi source also pins (mise-bump bumps it each month), and
# chezmoi from `chezmoi --version`. Then lock and run check.sh. Review, commit,
# and push the change yourself. Needs docker.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
WEB="$REPO/templates/web"

# --- Host versions ---
# Each tool in mise.toml that the host config also pins, with chezmoi from
# `chezmoi --version`. A tool the host does not pin keeps its cloud pin.
host_config="$(chezmoi source-path)/dot_config/mise/config.toml"
changed=0
while read -r key; do
  if [[ "$key" == chezmoi ]]; then
    new="$(chezmoi --version | sed -n 's/^chezmoi version v\([^,]*\),.*/\1/p')"
  else
    [[ "$(yq -p toml -oy ".tools | has(\"$key\")" "$host_config")" == true ]] || continue
    new="$(yq -p toml -oy ".tools[\"$key\"] | (.version // .)" "$host_config")"
  fi
  [[ "$new" =~ ^[0-9]+(\.[0-9]+)*$ ]] || {
    echo "cloud-tools-bump: no host version for $key: '$new'" >&2
    exit 1
  }
  old="$(yq -p toml -oy ".tools[\"$key\"]" "$WEB/mise.toml")"
  [[ "$old" == "$new" ]] && continue

  # --- Write ---
  # sed keeps the comments that a TOML rewrite would drop. Its pattern matches the
  # current line format only, so stop if it did not match.
  sed -E -i '' "s#^(\"?)$key(\"?) = \".*\"\$#\1$key\2 = \"$new\"#" "$WEB/mise.toml"
  if [[ "$(yq -p toml -oy ".tools[\"$key\"]" "$WEB/mise.toml")" != "$new" ]]; then
    echo "cloud-tools-bump: could not write the $key pin in $WEB/mise.toml" >&2
    exit 1
  fi
  echo "cloud-tools-bump: $key $old -> $new"
  changed=1
done < <(yq -p toml -oy '.tools | keys | .[]' "$WEB/mise.toml")
if [[ "$changed" == 0 ]]; then
  echo "cloud-tools-bump: the cloud pins match the host"
  exit 0
fi

# --- Lock and check ---
(cd "$WEB" && mise lock --platform linux-x64,linux-arm64)
"$HERE/check.sh"
echo "cloud-tools-bump: check passed. Review, commit, and push:"
git -C "$REPO" status --short -- "$WEB"
