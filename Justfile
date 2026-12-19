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
# The sandbox of Docker Sandboxes that coding-agent-sandbox creates. It mounts this repository
# at its path on the Mac. SBX_NAME names another sandbox, as it does for `just sbx` there.
SANDBOX := env("SBX_NAME", "coding-agent-sandbox")

# Recipes for Herdr state, such as the machines list. Kept beside the Herdr
# documents; imported so `just --list` shows them here too.
import 'dot_config/herdr-app/justfile'

# ──────────────────────────────────────────────────────────────────────────────
# Setup & integration
# ──────────────────────────────────────────────────────────────────────────────

# Run `just` with no args to show available commands, grouped by type.
default:
    @just --list --unsorted

# Pull, then run chezmoi and extensions locally and inside the sandbox (full refresh).
[group('sync')]
update-all:
    @echo "==> Pulling latest from origin/main"
    git pull origin main
    @echo "==> chezmoi diff: local (what apply will change)"
    @just chezmoi-diff
    @echo "==> chezmoi diff: sandbox (what apply will change)"
    @just chezmoi-diff-sandbox
    @echo "==> Applying chezmoi (local + sandbox)"
    @just chezmoi-all
    @echo "==> Installing extensions (local + sandbox)"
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
# --safe=false: in the sandbox, as in the devcontainer, ~/.claude and ~/.pi are separate
# mounts. chezmoi caches one temp dir per device ID, so an atomic rename from ~/.claude into
# another mount fails with "invalid cross-device link".
# Paths limit it to those targets: `just chezmoi ~/.claude/rules`.
[group('chezmoi')]
chezmoi *PATHS:
    chezmoi apply --safe=false --source "{{ REPO }}" --destination "{{ env('HOME') }}" {{ PATHS }}

# Each *-sandbox recipe runs its recipe in the sandbox through this one. A stopped sandbox stays
# stopped, because `sbx exec` would start it. `-i $([ -t 0 ] && echo -t)` adds -t only when
# stdin is a terminal: an agent shell has none.
[private]
_sandbox RECIPE:
    @sbx ls --format json | jq -e --arg name "{{ SANDBOX }}" 'any(.[]; .name == $name and .status == "running")' >/dev/null || { echo "The sandbox {{ SANDBOX }} does not run. Start it with: cbx --start" >&2; exit 1; }
    sbx exec -w "{{ REPO }}" -i $([ -t 0 ] && echo -t) "{{ SANDBOX }}" just {{ RECIPE }}

# Run `just chezmoi` inside the sandbox.
[group('chezmoi')]
chezmoi-sandbox: (_sandbox "chezmoi")

# Run `just chezmoi` both locally and inside the sandbox.
[group('chezmoi')]
chezmoi-all:
    @echo "==> chezmoi: local"
    @just chezmoi
    @echo "==> chezmoi: sandbox"
    @just chezmoi-sandbox

# Preview what `just chezmoi` would change without writing anything.
# Paths limit it to those targets.
[group('chezmoi')]
chezmoi-diff *PATHS:
    chezmoi diff --source "{{ REPO }}" --destination "{{ env('HOME') }}" {{ PATHS }}

# Run `just chezmoi-diff` inside the sandbox.
[group('chezmoi')]
chezmoi-diff-sandbox: (_sandbox "chezmoi-diff")

# Track a $HOME file in this repo: `just chezmoi-add ~/.config/foo`.
[group('chezmoi')]
chezmoi-add +PATHS:
    chezmoi add --source "{{ REPO }}" {{ PATHS }}

# --- APM ---

# Deploy APM deps (MCP servers + skills from apm.yml) to user scope only.
[group('apm')]
apm:
    "{{ SCRIPTS }}/extensions/apm/install.sh"

# Run `just apm` inside the sandbox.
[group('apm')]
apm-sandbox: (_sandbox "apm")

# Run `just apm` both locally and inside the sandbox.
[group('apm')]
apm-all:
    @echo "==> apm: local"
    @just apm
    @echo "==> apm: sandbox"
    @just apm-sandbox

# Preview APM changes without writing (reads repo apm.yml, user scope).
[group('apm')]
apm-diff:
    apm install -g --dry-run

# --- Extensions ---

# Run the full extension installer: chezmoi apply, node hook deps, Claude plugins, APM deps.
[group('extensions')]
extensions:
    "{{ SCRIPTS }}/extensions/install.sh"

# Run `just extensions` inside the sandbox.
[group('extensions')]
extensions-sandbox: (_sandbox "extensions")

# Run `just extensions` both locally and inside the sandbox.
[group('extensions')]
extensions-all:
    @echo "==> extensions: local"
    @just extensions
    @echo "==> extensions: sandbox"
    @just extensions-sandbox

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

# Run `just pi-update` inside the sandbox.
[group('pi')]
pi-update-sandbox: (_sandbox "pi-update")

# Run `just pi-update` both locally and inside the sandbox.
[group('pi')]
pi-update-all:
    @echo "==> pi-update: local"
    @just pi-update
    @echo "==> pi-update: sandbox"
    @just pi-update-sandbox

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
    "{{ SCRIPTS }}/inspect/hooks/hooks-e2e.sh"

# Time the TypeScript hooks on tool calls replayed from ~/.claude/projects, and update docs/hooks/performance/. Takes hours.
[group('hooks')]
hooks-perf:
    node "{{ SCRIPTS }}/inspect/hooks/hooks-perf.ts" --write "{{ REPO }}/docs/hooks/performance"

# Write docs/hooks/performance/ again from the results of the last hooks-perf run, with no replay. Takes seconds.
[group('hooks')]
hooks-perf-render:
    node "{{ SCRIPTS }}/inspect/hooks/hooks-perf.ts" --render --write "{{ REPO }}/docs/hooks/performance"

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

# Check bootstrap scripts, settings, and failure handling without Docker or network access.
[group('cloud')]
bootstrap-check:
    shellcheck templates/bootstrap/*.sh templates/bootstrap/{lib,test}/*.sh scripts/cloud/*.sh
    shfmt -d -i 2 -ci templates/bootstrap scripts/cloud
    bash templates/bootstrap/test/tools.sh
    bash templates/bootstrap/test/launchers.sh
    bash dot_claude/skills/install-bootstrap/test/test.sh
    bash dot_codex/hooks/test/modify-hooks-json.sh

# Run each cloud entry point twice in Docker on the native architecture.
[group('cloud')]
bootstrap-test:
    "{{ SCRIPTS }}/cloud/check.sh" --bootstrap

# Run the shared tool installer in amd64 and arm64 Docker containers before you push new pins.
[group('cloud')]
cloud-tools-check:
    "{{ SCRIPTS }}/cloud/check.sh"

# Set the templates/bootstrap/tools/mise.toml pins for chezmoi and each tool the host mise config pins to the host versions, then lock in the newest lockfile format and run cloud-tools-check. Needs docker.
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

# Shellcheck all scripts. find recurses, so nested dirs (e.g. extensions/apm/, templates/bootstrap/) are covered.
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
    @"{{ SCRIPTS }}/inspect/stale/stale.sh"

# Run `just stale` inside the sandbox.
[group('inspect')]
stale-sandbox: (_sandbox "stale")

# ──────────────────────────────────────────────────────────────────────────────
# Cleanup
# ──────────────────────────────────────────────────────────────────────────────

# `-` on clean-stale-all: its sandbox run exits 1 on abort, and the backups are unrelated.
# Run `just clean-stale-all`, then `just clean-backups-all`.
[group('cleanup')]
clean:
    -@just clean-stale-all
    @just clean-backups-all

# Delete the stale paths that `just stale` lists (first two sections), after a confirm prompt.
[group('cleanup')]
clean-stale:
    @"{{ SCRIPTS }}/inspect/stale/stale.sh" --delete

# Run `just clean-stale` inside the sandbox.
[group('cleanup')]
clean-stale-sandbox: (_sandbox "clean-stale")

# `-` on the local run: clean-stale exits 1 on abort or when only catalog rows remain,
# and the sandbox has its own stale paths and its own prompt.
# Run `just clean-stale` both locally and inside the sandbox.
[group('cleanup')]
clean-stale-all:
    @echo "==> clean-stale: local"
    -@just clean-stale
    @echo "==> clean-stale: sandbox"
    @just clean-stale-sandbox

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

# Run `just clean-backups` inside the sandbox.
[group('cleanup')]
clean-backups-sandbox: (_sandbox "clean-backups")

# Run `just clean-backups` both locally and inside the sandbox.
[group('cleanup')]
clean-backups-all:
    @echo "==> clean-backups: local"
    @just clean-backups
    @echo "==> clean-backups: sandbox"
    @just clean-backups-sandbox