#!/usr/bin/env bash
# Run only inside the disposable container created by scripts/cloud/check.sh.
set -euo pipefail
cd /tmp/bootstrap-source
[[ $HOME == /home/node && -f /.dockerenv && ! -e .git ]] || exit 1

# Test the working tree, including unpublished changes, instead of GitHub main.
git init -q -b main
git add -f .
git -c user.name=bootstrap -c user.email=bootstrap@example.invalid commit -qm fixture
git config --global "url.file://$PWD.insteadOf" https://github.com/hyperfocus1337/coding-agent-config.git
export PATH="$HOME/.local/bin:$PATH"

echo "==> Claude Code: fresh install and refresh"
for run in 1 2; do
  CLAUDE_CODE_REMOTE=true BOOTSTRAP_STRICT=1 bash templates/bootstrap/claude.sh
  test -s "$HOME/.claude/CLAUDE.md"
  test -s "$HOME/.claude/settings.json"
  git -C "$HOME/coding-agent-config" diff --exit-code HEAD
  echo "ok   Claude Code run $run"
done

echo "==> Codex: fresh install and refresh"
export HOME=/tmp/codex-home
# The APM installer otherwise selects /home/$(whoami)/.claude, the first test's home.
export CLAUDE_CONFIG_DIR="$HOME/.claude"
mkdir -p "$HOME"
export PATH="$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin"
for run in 1 2; do
  bash templates/bootstrap/codex.sh
  test -s "$HOME/.agents/skills/terraform-skill/SKILL.md"
  test ! -e "$HOME/.claude/settings.json"
  echo "ok   Codex run $run"
done
