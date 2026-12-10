# rumdl writes its cache to .rumdl_cache/ in the directory where it runs. Keep it out of repositories.
# Claude Code sessions get the same value from env.RUMDL_CACHE_DIR in ~/.claude/settings.json.
set -gx RUMDL_CACHE_DIR "$HOME/.cache/rumdl"
