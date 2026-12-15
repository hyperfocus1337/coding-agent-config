# Templates

[Cloud setup](bootstrap/README.md) provides two entry points. Claude Code runs [`claude.sh`](bootstrap/claude.sh) from a repository hook. Codex Cloud runs [`codex.sh`](bootstrap/codex.sh) from the environment settings. Both use [the shared installer](bootstrap/lib/bootstrap.sh) and the [locked tools](bootstrap/tools/mise.toml).

The [`web/`](web/) scripts forward calls from older hooks and environments. chezmoi skips the templates directory.
