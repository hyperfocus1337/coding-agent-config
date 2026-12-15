# Cloud setup for Claude Code and Codex

Both platforms share [tools, hooks, rules, and skills](docs/environment.md). Choose how to start the bootstrap.

| Platform                                          | Script                   | When it runs                                              |
| ------------------------------------------------- | ------------------------ | --------------------------------------------------------- |
| [Codex Cloud in ChatGPT](#codex-cloud-in-chatgpt) | [`codex.sh`](codex.sh)   | During environment setup or refresh                       |
| [Claude Code](#claude-code)                       | [`claude.sh`](claude.sh) | At session start and optionally before Claude Code starts |

## Git identity

Set these variables in the environment settings on either platform. Use the values of `git config user.name` and `git config user.email` on your machine. The Claude Code `install-bootstrap` skill can print all four entries for you.

```text
GIT_AUTHOR_NAME=<name>
GIT_AUTHOR_EMAIL=<email>
GIT_COMMITTER_NAME=<name>
GIT_COMMITTER_EMAIL=<email>
```

These variables override the image's Git configuration. Keep personal values out of the repository.

## Codex Cloud in ChatGPT

1. Add this repository at `/workspace/coding-agent-config`. Choose a revision that contains [`codex.sh`](codex.sh).
2. For restricted networking, select the package manager preset and allow `tuf-repo-cdn.sigstore.dev` for [npm verification](docs/research.md#npm-provenance-and-sigstore).
3. Paste this into **Install script**. Adjust the path if you chose a different checkout location.

```bash
#!/bin/bash
set -euo pipefail
exec bash /workspace/coding-agent-config/templates/bootstrap/codex.sh
```

Save the settings, run setup, and [check the installation](docs/testing.md#codex-cloud). Publish the environment and [verify the snapshot](docs/testing.md#check-a-published-snapshot) in a new task. To pick up changes later, refresh the checkout, rerun setup, and publish again.

## Claude Code

> **Warning** — At each cloud session start, the script [turns off the destructive command guard](docs/environment.md#hooks-and-permissions) for all agents sharing the global Git configuration. It also resets `~/coding-agent-config` to `origin/main`. Keep edits in your project checkout.

### Install into a repository

1. In the target repository, invoke [`install-bootstrap`](../../dot_claude/skills/install-bootstrap/SKILL.md) or ask Claude to “bootstrap this repo for the web”.
2. Choose a profile. Both add the startup hook and hide Claude Code attribution in commits and pull requests. The default `minimal` also applies [denied permissions and disabled features](../../dot_claude/settings-minimal.json) to everyone using Claude Code in the repository. Choose `full` to avoid adding those restrictions.
3. Commit `.claude/settings.json`. [Check the hook](docs/testing.md#check-the-hook) in a new cloud session on [claude.ai/code](https://claude.ai/code), Android, or CI.

If an existing hook pipes `templates/bootstrap/claude.sh` directly into Bash, rerun `install-bootstrap` and commit the updated hook. It checks that the download succeeded before running the script.

If you use a [Context7 API key](docs/environment.md#mcp-servers-and-secrets), set `CONTEXT7_API_KEY` in the environment before starting the session.

### Run the bootstrap before Claude Code starts

Claude Code reads user settings before the repository hook runs. To install them earlier, paste this optional script into **Setup script**.

```bash
#!/bin/bash
export CLAUDE_CODE_REMOTE=true BOOTSTRAP_STRICT=1
command -v claude >/dev/null || exit 0
script=$(curl -fsSL https://raw.githubusercontent.com/hyperfocus1337/coding-agent-config/main/templates/bootstrap/claude.sh) || exit 1
[ -n "$script" ] || exit 1
bash -c "$script"
```

Keep the repository hook for environments without a setup script. [Check the setup log](docs/testing.md#check-the-setup-script) even if the session starts.

## Documentation

- [Environment](docs/environment.md) lists installed tools, platform differences, and optional components.
- [Implementation](docs/implementation.md) explains how the scripts install and update files.
- [Testing and troubleshooting](docs/testing.md) covers verification and recovery.
- [Research](docs/research.md) records network limits and runtime observations.
