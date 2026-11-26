#!/bin/bash

set -e

# Apply the disabled flags from dot_claude/modify_private_settings.json.tmpl.
#
# settings.json owns enable/disable state: `claude plugin install` sets a
# plugin to true in ~/.claude/settings.json, and the modify script merges the
# repo values back over that file. So a second apply of that one file restores
# every `false` entry, with no second list of plugins.
#
# Which plugins exist and where they belong is a different question, answered
# by the install-plugins catalog. A plugin is disabled here, and not
# uninstalled, when its MCP servers would otherwise load: a single plugin MCP
# server cannot be disabled on its own. See docs/mcp/disabling-servers.md.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"

chezmoi apply --source "$REPO_ROOT" --destination "$HOME" "$HOME/.claude/settings.json"
