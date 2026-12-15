#!/usr/bin/env bash
# Run the production installer on each Linux platform with release lookup hosts blocked.
set -euo pipefail

bootstrap="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../templates/bootstrap" && pwd)"
options=(-i -u node -v "$bootstrap:/bootstrap:ro")
# The Codex proxy CA is part of the outer image's trust bundle.
if [[ -n "${CODEX_PROXY_CERT:-}" ]]; then
  options+=(-v /etc/ssl/certs/ca-certificates.crt:/etc/ssl/certs/ca-certificates.crt:ro
    -e NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt)
fi

for platform in linux/amd64 linux/arm64; do
  echo "==> $platform"
  docker run --platform "$platform" "${options[@]}" \
    --add-host api.github.com:0.0.0.0 --add-host mise-versions.jdx.dev:0.0.0.0 \
    --add-host mise.jdx.dev:0.0.0.0 --add-host mise.run:0.0.0.0 \
    --rm node:22-bookworm bash -euo pipefail -c '
      source /bootstrap/lib/bootstrap.sh
      install_cloud_tools strict
      verify_cloud_tools
      # Check the links on PATH, as a session outside the mise project would.
      yamllint --version
      ansible-lint --version
      http --version
      csvlook --version
      echo sponge-ok | sponge
      echo ts-ok | ts
      fd --version
      mlr --version
      just --version
      ast-grep --version'
done
