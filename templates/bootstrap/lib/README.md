# Shared bootstrap library

[`bootstrap.sh`](bootstrap.sh) provides Bash functions to install the [pinned CLI tools](../tools/mise.toml) and APM, link executables into `~/.local/bin`, and verify tools and skills.

For cloud setup, run [`claude.sh`](../claude.sh) or [`codex.sh`](../codex.sh). Both scripts and the [Docker check](../../../scripts/cloud/check.sh) source this library.
