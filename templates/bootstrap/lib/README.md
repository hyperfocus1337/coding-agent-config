# Shared bootstrap library

[`bootstrap.sh`](bootstrap.sh) provides Bash functions to install the [pinned CLI tools](../tools/mise.toml) and APM, link executables into `~/.local/bin`, and verify tools and skills.

[`verify-codex.sh`](verify-codex.sh) checks the installed Codex files and hook commands. Run it with Bash to check a published snapshot.

For cloud setup, run [`claude.sh`](../claude.sh) or [`codex.sh`](../codex.sh). Both scripts and the [Docker check](../../../scripts/cloud/check.sh) source this library.
