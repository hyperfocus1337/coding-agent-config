#!/usr/bin/env bash
# Exercise link and install policies without writing to the user's bin directory.
set -euo pipefail

# shellcheck source=templates/bootstrap/lib/bootstrap.sh
source "$(dirname "${BASH_SOURCE[0]}")/../lib/bootstrap.sh"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
LOCAL_BIN="$tmp/bin"
mkdir -p "$LOCAL_BIN" "$tmp/tool path"
mise() {
  case "$1" in
    --version) echo "$MISE_VERSION fixture" ;;
    -C)
      case "$3" in
        bin-paths) echo "$tmp/tool path" ;;
        ls) echo "missing optional tool" ;;
        install) return 1 ;;
        which) [[ $4 == chezmoi || $4 == dcg ]] ;;
        *) return 1 ;;
      esac
      ;;
    *) return 1 ;;
  esac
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

warnings=0
warn() { warnings=$((warnings + 1)); }
if install_cloud_tools strict; then
  echo "Expected a failed installation to stop strict setup" >&2
  exit 1
fi
[[ $warnings == 0 ]]
install_cloud_tools warn
[[ $warnings == 1 ]]
echo "ok   optional install failure stops strict setup and warns once in Claude"
