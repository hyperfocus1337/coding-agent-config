set shell := ["bash", "-cu"]

# ──────────────────────────────────────────────────────────────────────────────
# Variables
# ──────────────────────────────────────────────────────────────────────────────

REPO := justfile_directory()
SCRIPTS := REPO / "scripts"
TEMPLATES := REPO / "templates"
CLAUDE_HOME := env("CLAUDE_HOME", env("HOME") / ".claude")
SKILL_CATALOG := REPO / "dot_claude/skills/install-skills/assets/skills.json"
PLUGIN_CATALOG := REPO / "dot_claude/skills/install-plugins/assets/plugins.json"
CONTAINER := "coding-agent-sandbox-devcontainer"
CONTAINER_USER := "agent" # devcontainer runs as non-root `agent`; exec as root hits wrong $HOME + missing PATH
CONTAINER_REPO := "/workspaces/groups/agents/coding-agent-config"

# Recipes for Herdr state, such as the machines list. Kept beside the Herdr
# documents; imported so `just --list` shows them here too.
import 'dot_config/herdr-app/justfile'

# ──────────────────────────────────────────────────────────────────────────────
# Setup & integration
# ──────────────────────────────────────────────────────────────────────────────

# Run `just` with no args to show available commands, grouped by type.
default:
    @just --list --unsorted

# Pull, then run chezmoi and extensions locally and inside the devcontainer (full refresh).
[group('sync')]
update-all:
    @echo "==> Pulling latest from origin/main"
    git pull origin main
    @echo "==> chezmoi diff: local (what apply will change)"
    @just chezmoi-diff
    @echo "==> chezmoi diff: devcontainer (what apply will change)"
    @just chezmoi-diff-devcontainer
    @echo "==> Applying chezmoi (local + devcontainer)"
    @just chezmoi-all
    @echo "==> Installing extensions (local + devcontainer)"
    @just extensions-all

# Pull the repo, then re-run chezmoi to refresh $HOME (light, local only).
[group('sync')]
pull:
    @echo "==> Pulling latest from origin/main"
    git pull origin main
    @echo "==> Applying chezmoi"
    @just chezmoi

# --- chezmoi ---

# Apply this repo to $HOME with chezmoi. Repo root is the chezmoi source dir.
# --safe=false: in the devcontainer, ~/.claude and ~/.pi are separate volumes on one
# btrfs device. chezmoi caches one temp dir per device ID, so an atomic rename from
# ~/.claude into ~/.pi fails with "invalid cross-device link".
# Paths limit it to those targets: `just chezmoi ~/.claude/rules`.
[group('chezmoi')]
chezmoi *PATHS:
    chezmoi apply --safe=false --source "{{ REPO }}" --destination "{{ env('HOME') }}" {{ PATHS }}

# *-devcontainer recipes: `-i $([ -t 0 ] && echo -t)` adds -t only when stdin is a terminal.
# Agent shells have no TTY, and `docker exec -t` fails there with "the input device is not a TTY".
# Run `just chezmoi` inside the devcontainer.
[group('chezmoi')]
chezmoi-devcontainer:
    docker exec -u {{ CONTAINER_USER }} -w {{ CONTAINER_REPO }} -i $([ -t 0 ] && echo -t) {{ CONTAINER }} just chezmoi

# Run `just chezmoi` both locally and inside the devcontainer.
[group('chezmoi')]
chezmoi-all:
    @echo "==> chezmoi: local"
    @just chezmoi
    @echo "==> chezmoi: devcontainer"
    @just chezmoi-devcontainer

# Preview what `just chezmoi` would change without writing anything.
# Paths limit it to those targets.
[group('chezmoi')]
chezmoi-diff *PATHS:
    chezmoi diff --source "{{ REPO }}" --destination "{{ env('HOME') }}" {{ PATHS }}

# Run `just chezmoi-diff` inside the devcontainer.
[group('chezmoi')]
chezmoi-diff-devcontainer:
    docker exec -u {{ CONTAINER_USER }} -w {{ CONTAINER_REPO }} -i $([ -t 0 ] && echo -t) {{ CONTAINER }} just chezmoi-diff

# Track a $HOME file in this repo: `just chezmoi-add ~/.config/foo`.
[group('chezmoi')]
chezmoi-add +PATHS:
    chezmoi add --source "{{ REPO }}" {{ PATHS }}

# --- APM ---

# Deploy APM deps (MCP servers + skills from apm.yml) to user scope only.
[group('apm')]
apm:
    "{{ SCRIPTS }}/extensions/apm/install.sh"

# Run `just apm` inside the devcontainer.
[group('apm')]
apm-devcontainer:
    docker exec -u {{ CONTAINER_USER }} -w {{ CONTAINER_REPO }} -i $([ -t 0 ] && echo -t) {{ CONTAINER }} just apm

# Run `just apm` both locally and inside the devcontainer.
[group('apm')]
apm-all:
    @echo "==> apm: local"
    @just apm
    @echo "==> apm: devcontainer"
    @just apm-devcontainer

# Preview APM changes without writing (reads repo apm.yml, user scope).
[group('apm')]
apm-diff:
    apm install -g --dry-run

# --- Extensions ---

# Run the full extension installer: chezmoi apply, node hook deps, Claude plugins, APM deps.
[group('extensions')]
extensions:
    "{{ SCRIPTS }}/extensions/install.sh"

# Run `just extensions` inside the devcontainer.
[group('extensions')]
extensions-devcontainer:
    docker exec -u {{ CONTAINER_USER }} -w {{ CONTAINER_REPO }} -i $([ -t 0 ] && echo -t) {{ CONTAINER }} just extensions

# Run `just extensions` both locally and inside the devcontainer.
[group('extensions')]
extensions-all:
    @echo "==> extensions: local"
    @just extensions
    @echo "==> extensions: devcontainer"
    @just extensions-devcontainer

# Update all installed plugin marketplaces from their sources.
[group('extensions')]
update-marketplaces:
    "{{ SCRIPTS }}/extensions/plugins/update.sh"

# --- pi ---

# Type-check the pi extensions in dot_pi/agent/extensions and run their self-checks.
[group('pi')]
pi-check:
    "{{ SCRIPTS }}/check/pi/check.sh"

# Apply the pi tree only: extensions, settings, AGENTS.md symlink. Leaves ~/.claude alone.
[group('pi')]
pi-apply:
    chezmoi apply --source "{{ REPO }}" --destination "{{ env('HOME') }}" "{{ env('HOME') }}/.pi"

# Preview what `just pi-apply` would change without writing anything.
[group('pi')]
pi-diff:
    chezmoi diff --source "{{ REPO }}" --destination "{{ env('HOME') }}" "{{ env('HOME') }}/.pi"

# Apply the pi tree, then run the extension checks against what is installed.
[group('pi')]
pi: pi-apply pi-check

# Update the pi packages that ~/.pi/agent/settings.json lists, then refresh the model catalogs. Leaves pi itself alone.
[group('pi')]
pi-update:
    pi update --extensions
    pi update --models

# Run `just pi-update` inside the devcontainer.
[group('pi')]
pi-update-devcontainer:
    docker exec -u {{ CONTAINER_USER }} -w {{ CONTAINER_REPO }} -i $([ -t 0 ] && echo -t) {{ CONTAINER }} just pi-update

# Run `just pi-update` both locally and inside the devcontainer.
[group('pi')]
pi-update-all:
    @echo "==> pi-update: local"
    @just pi-update
    @echo "==> pi-update: devcontainer"
    @just pi-update-devcontainer

# --- hooks ---

# Type-check and validate the TypeScript hooks in dot_claude/hooks, then run each test/check.ts.
[group('hooks')]
hooks-check:
    "{{ SCRIPTS }}/check/hooks/check.sh"

# Check all supported code files, including clean files. Missing tools fail the check.
[group('hooks')]
lint-code directory=".":
    node "{{ REPO }}/dot_claude/hooks/lint-code/repository.ts" "{{ directory }}"

# Run one real Claude Code session in code mode and check the block-end format of format-code. Run it after a Claude Code upgrade; it spends tokens.
[group('hooks')]
hooks-e2e:
    "{{ SCRIPTS }}/inspect/hooks-e2e.sh"

# Time the TypeScript hooks on tool calls replayed from ~/.claude/projects, and update docs/hooks/performance/. Takes hours.
[group('hooks')]
hooks-perf:
    node "{{ SCRIPTS }}/inspect/hooks-perf.ts" --write "{{ REPO }}/docs/hooks/performance"

# Write docs/hooks/performance/ again from the results of the last hooks-perf run, with no replay. Takes seconds.
[group('hooks')]
hooks-perf-render:
    node "{{ SCRIPTS }}/inspect/hooks-perf.ts" --render --write "{{ REPO }}/docs/hooks/performance"

# Print docs/hooks/performance/data/<file>.csv sorted by a column: numbers largest first, text A to Z. An agent keeps only its rows. Example: just hooks-perf-sort p95_ms summary "Claude Code"
[group('hooks')]
hooks-perf-sort column="session_ms" file="summary" agent="":
    sqlite3 :memory: -cmd '.import --csv "{{ REPO }}/docs/hooks/performance/data/{{ file }}.csv" data' -cmd '.mode table' \
        "SELECT * FROM data WHERE agents LIKE '%{{ agent }}%' ORDER BY CASE WHEN {{ column }} GLOB '[0-9]*' THEN CAST({{ column }} AS REAL) END DESC, {{ column }}"

# Open docs/hooks/performance/data/<file>.csv in csvlens. An agent keeps only its rows. mise downloads csvlens on the first run. Example: just hooks-perf-view summary "Claude Code"
[group('hooks')]
hooks-perf-view file="summary" agent="":
    mise exec github:YS-L/csvlens@0.15.1 -- csvlens -c {{ if agent == "" { "" } else { "--filter '" + agent + "'" } }} "{{ REPO }}/docs/hooks/performance/data/{{ file }}.csv"

# --- cloud ---

# Install templates/web/tools/mise.toml the way templates/web/bootstrap.sh does, in amd64 and arm64 containers. Run it after you change mise.toml or mise.lock, before you push. Needs docker.
[group('cloud')]
cloud-tools-check:
    "{{ SCRIPTS }}/cloud/check.sh"

# Set the templates/web/tools/mise.toml pins for chezmoi and each tool the host mise config pins to the host versions, then lock in the newest lockfile format and run cloud-tools-check. Needs docker.
[group('cloud')]
cloud-tools-bump:
    "{{ SCRIPTS }}/cloud/bump.sh"

# ──────────────────────────────────────────────────────────────────────────────
# Lint & format
# ──────────────────────────────────────────────────────────────────────────────

# Lint the changed and untracked files: lint-code, Vale on Markdown, and oxfmt. Run it before you report a change as done.
[group('lint & format')]
check-changed:
    "{{ SCRIPTS }}/check/changed.sh"

# Shellcheck all scripts. find recurses, so nested dirs (e.g. extensions/apm/, templates/web/) are covered.
[group('lint & format')]
lint-shell:
    find "{{ SCRIPTS }}" "{{ TEMPLATES }}" -name '*.sh' -print0 | xargs -0 shellcheck

# Format scripts in place. shfmt walks the roots recursively (by shebang/.sh).
[group('lint & format')]
fmt:
    shfmt -w -i 2 -ci "{{ SCRIPTS }}" "{{ TEMPLATES }}"

# Check formatting without writing. Non-zero exit if anything would change.
[group('lint & format')]
fmt-check:
    shfmt -d -i 2 -ci "{{ SCRIPTS }}" "{{ TEMPLATES }}"

# ──────────────────────────────────────────────────────────────────────────────
# Package
# ──────────────────────────────────────────────────────────────────────────────

# Publish changed skills as versioned GitHub Release assets (patch-bumps on content change).
[group('package')]
publish-skills:
    "{{ SCRIPTS }}/publish/publish-skills.sh"

# Show which skills would publish without creating releases or touching the lock file.
[group('package')]
publish-skills-dry:
    "{{ SCRIPTS }}/publish/publish-skills.sh" --dry-run

# ──────────────────────────────────────────────────────────────────────────────
# Inspect
# ──────────────────────────────────────────────────────────────────────────────

# Show user-scoped MCP servers configured for Claude Code.
[group('inspect')]
mcp-list:
    claude mcp list

# Show APM-managed deps resolved in the lockfile.
[group('inspect')]
apm-list:
    apm list

# Show installed plugins.
[group('inspect')]
plugin-list:
    claude plugin list

# Print the skill catalog as a table.
[group('inspect')]
skill-catalog:
    @jq -r '["ID","CHANNEL","SCOPE","STATUS","USE WHEN"], (.skills[] | [.id, .channel, .scope, .status, .use_when]) | join("|")' "{{ SKILL_CATALOG }}" | column -t -s '|'

# Print the skills that should move off user scope, with the reason.
[group('inspect')]
skill-candidates:
    @jq -r '.skills[] | select(.status | test("candidate")) | "\(.id)|\(.why)"' "{{ SKILL_CATALOG }}" | column -t -s '|'

# Print the plugin catalog as a table.
[group('inspect')]
plugin-catalog:
    @jq -r '["ID","SCOPE","STATUS","USE WHEN"], (.plugins[] | [.id, .scope, .status, .use_when]) | join("|")' "{{ PLUGIN_CATALOG }}" | column -t -s '|'

# Print the plugins that should move off user scope, with the reason.
[group('inspect')]
plugin-candidates:
    @jq -r '.plugins[] | select(.status | test("candidate")) | "\(.id)|\(.use_when)"' "{{ PLUGIN_CATALOG }}" | column -t -s '|'

# List leftovers in the trees chezmoi manages under the agent homes after a rename or a move. Exit 1 if any.
[group('inspect')]
stale:
    @"{{ SCRIPTS }}/inspect/stale.sh"

# Run `just stale` inside the devcontainer.
[group('inspect')]
stale-devcontainer:
    docker exec -u {{ CONTAINER_USER }} -w {{ CONTAINER_REPO }} {{ CONTAINER }} just stale

# ──────────────────────────────────────────────────────────────────────────────
# Cleanup
# ──────────────────────────────────────────────────────────────────────────────

# `-` on clean-stale-all: its devcontainer run exits 1 on abort, and the backups are unrelated.
# Run `just clean-stale-all`, then `just clean-backups-all`.
[group('cleanup')]
clean:
    -@just clean-stale-all
    @just clean-backups-all

# Delete the stale paths that `just stale` lists (first two sections), after a confirm prompt.
[group('cleanup')]
clean-stale:
    @"{{ SCRIPTS }}/inspect/stale.sh" --delete

# Run `just clean-stale` inside the devcontainer.
[group('cleanup')]
clean-stale-devcontainer:
    docker exec -u {{ CONTAINER_USER }} -w {{ CONTAINER_REPO }} -i $([ -t 0 ] && echo -t) {{ CONTAINER }} just clean-stale

# `-` on the local run: clean-stale exits 1 on abort or when only catalog rows remain,
# and the devcontainer has its own stale paths and its own prompt.
# Run `just clean-stale` both locally and inside the devcontainer.
[group('cleanup')]
clean-stale-all:
    @echo "==> clean-stale: local"
    -@just clean-stale
    @echo "==> clean-stale: devcontainer"
    @just clean-stale-devcontainer

# Remove timestamped settings.json backups
[group('cleanup')]
clean-backups:
    #!/usr/bin/env bash
    set -u # error on unbound variables
    shopt -s nullglob # glob expands to empty array if no matches
    files=("{{ CLAUDE_HOME }}"/settings.json.bak.*)
    if (( ${#files[@]} == 0 )); then # nullglob: empty array = no backups found
      echo "No settings.json backups in {{ CLAUDE_HOME }}/."
      exit 0
    fi
    printf 'Will remove:\n'; printf '  %s\n' "${files[@]}"
    read -r -p "Proceed? [y/N] " ans
    if [[ "$ans" == "y" || "$ans" == "Y" ]]; then rm -f "${files[@]}" && echo "Removed."; else echo "Aborted."; fi

# Run `just clean-backups` inside the devcontainer.
[group('cleanup')]
clean-backups-devcontainer:
    docker exec -u {{ CONTAINER_USER }} -w {{ CONTAINER_REPO }} -i $([ -t 0 ] && echo -t) {{ CONTAINER }} just clean-backups

# Run `just clean-backups` both locally and inside the devcontainer.
[group('cleanup')]
clean-backups-all:
    @echo "==> clean-backups: local"
    @just clean-backups
    @echo "==> clean-backups: devcontainer"
    @just clean-backups-devcontainer