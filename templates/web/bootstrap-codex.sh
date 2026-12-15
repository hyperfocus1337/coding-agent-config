#!/usr/bin/env bash
# Compatibility for published environments with the original install command.
exec bash "$(dirname "${BASH_SOURCE[0]}")/../bootstrap/codex.sh"
