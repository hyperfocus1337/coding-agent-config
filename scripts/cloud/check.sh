#!/usr/bin/env bash
# Run both entry points natively (--bootstrap), or check the tool installer on the given platforms,
# by default linux/amd64 and linux/arm64.
set -euo pipefail

bootstrap="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../templates/bootstrap" && pwd)"
options=(-i --rm)
# The Codex proxy CA is part of the outer image's trust bundle.
if [[ -n "${CODEX_PROXY_CERT:-}" ]]; then
  options+=(-v /etc/ssl/certs/ca-certificates.crt:/etc/ssl/certs/ca-certificates.crt:ro
    -e NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt)
fi

if [[ ${1:-} == --bootstrap ]]; then
  # Send only the bootstrap inputs. Keep the host checkout and Git credentials outside Docker.
  cd "$bootstrap/../.."
  git ls-files -z --cached --others --exclude-standard -- '.chezmoi*' 'dot_*' private_dot_freehand \
    templates/bootstrap scripts/extensions apm.yml |
    tar -cf - --null -T - |
    docker run "${options[@]}" node:22-bookworm bash -euc '
      sed -i s,http:,https:,g /etc/apt/sources.list.d/debian.sources
      apt-get update -qq
      apt-get install -yq --no-install-recommends jq
      install -d -o node -g node /tmp/bootstrap-source
      runuser -u node -- tar -xf - -C /tmp/bootstrap-source
      exec runuser -u node -- bash /tmp/bootstrap-source/templates/bootstrap/test/integration.sh'
  exit 0
fi

options+=(-u node -v "$bootstrap:/bootstrap:ro")
[[ $# -gt 0 ]] || set -- linux/amd64 linux/arm64
for platform in "$@"; do
  echo "==> $platform"
  docker run --platform "$platform" "${options[@]}" \
    --add-host api.github.com:0.0.0.0 --add-host mise-versions.jdx.dev:0.0.0.0 \
    --add-host mise.jdx.dev:0.0.0.0 --add-host mise.run:0.0.0.0 \
    node:22-bookworm bash -euo pipefail -c '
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
