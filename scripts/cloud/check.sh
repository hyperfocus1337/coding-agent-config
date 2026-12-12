#!/usr/bin/env bash
# Install templates/web/tools/mise.toml the way templates/web/bootstrap.sh does, in
# amd64 and arm64 containers that block the hosts the cloud refuses. Run it
# after you change mise.toml or mise.lock, before you push. Its mise steps
# mirror bootstrap.sh, so change both together. Needs docker.
set -euo pipefail

TOOLS="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../templates/web/tools" && pwd)"

for platform in linux/amd64 linux/arm64; do
  echo "==> $platform"
  docker run -i -u node --platform "$platform" -v "$TOOLS:/tools:ro" \
    --add-host api.github.com:0.0.0.0 --add-host mise-versions.jdx.dev:0.0.0.0 \
    --add-host mise.jdx.dev:0.0.0.0 --add-host mise.run:0.0.0.0 \
    --rm node:22-bookworm bash -euo pipefail -c '
      npm install -g --prefix "$HOME/.local" --silent mise@latest
      export PATH="$HOME/.local/bin:$PATH" MISE_LOCKED=true MISE_USE_VERSIONS_HOST=false
      # mise needs `python` on PATH for the pypi: tools, and this image has only python3.
      command -v python >/dev/null || ln -s "$(command -v python3)" "$HOME/.local/bin/python"
      mise -C /tools install
      mise -C /tools ls --current
      # The pypi: tools install into a venv of the image Python, so start each one.
      mise -C /tools exec -- yamllint --version
      mise -C /tools exec -- ansible-lint --version
      mise -C /tools exec -- http --version
      mise -C /tools exec -- csvlook --version
      # The conda: tool brings its own libraries and perl, so start a C program and a perl script.
      echo sponge-ok | mise -C /tools exec -- sponge
      echo ts-ok | mise -C /tools exec -- ts
      mise -C /tools exec -- fd --version
      mise -C /tools exec -- mlr --version
      mise -C /tools exec -- just --version
      mise -C /tools exec -- ast-grep --version'
done
