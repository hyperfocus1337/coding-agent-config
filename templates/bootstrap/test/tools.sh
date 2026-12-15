#!/usr/bin/env bash
# Exercise the link policy without writing to the user's bin directory.
set -euo pipefail

# shellcheck source=templates/bootstrap/lib/bootstrap.sh
source "$(dirname "${BASH_SOURCE[0]}")/../lib/bootstrap.sh"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
LOCAL_BIN="$tmp/bin"
mkdir -p "$LOCAL_BIN" "$tmp/tool path"
mise() {
  [[ $3 == bin-paths ]]
  echo "$tmp/tool path"
}

for tool in fresh stale custom file; do
  cp /bin/true "$tmp/tool path/$tool"
done
ln -s "$HOME/.local/share/mise/installs/previous/version" "$LOCAL_BIN/stale"
ln -s "$tmp/other" "$LOCAL_BIN/custom"
echo keep >"$LOCAL_BIN/file"

for run in 1 2; do
  link_cloud_tools
  [[ "$LOCAL_BIN/fresh" -ef "$tmp/tool path/fresh" ]]
  [[ "$LOCAL_BIN/stale" -ef "$tmp/tool path/stale" ]]
  [[ $(readlink "$LOCAL_BIN/custom") == "$tmp/other" ]]
  [[ $(cat "$LOCAL_BIN/file") == keep ]]
  echo "ok   tool links, run $run"
done
