# Cloud setup for Claude Code and Codex

Both scripts install the [CLI tools](tools/mise.toml), shared hooks, rules, commands, and skills from this repository. Choose the script for the platform that starts the session.

| Setup                     | [Claude Code](#claude-code)                                                 | [Codex Cloud in ChatGPT](#codex-cloud-in-chatgpt)                        |
| ------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Entry point               | [`claude.sh`](claude.sh)                                                    | [`codex.sh`](codex.sh)                                                   |
| When it runs              | A repository hook at session start and an optional environment setup script | The environment install script at setup or refresh                       |
| Source                    | A separate clone of `main` in `~/coding-agent-config`                       | The checkout in `/workspace/coding-agent-config`                         |
| Configuration             | Full cloud configuration, including Context7                                | Codex instructions, hooks, command adapter, shared skills, dcg, and Vale |
| Destructive command guard | The script turns it off globally at session start                           | On by default. The script respects existing settings                     |
| Failure reporting         | Warnings appear in the session. Strict setup fails on warnings              | A failed install or required check stops setup                           |

## Update existing environments

Use `templates/bootstrap/claude.sh` for Claude Code and `templates/bootstrap/codex.sh` for Codex Cloud. The two scripts under [`templates/web/`](../web/) forward calls from older environments. Run `install-bootstrap` again in an existing Claude Code repository to update the original hook URL in place.

## Git identity

On either platform, set these four variables in the environment settings. Use the name and email from `git config user.name` and `git config user.email` on your machine.

```text
GIT_AUTHOR_NAME=<name>
GIT_AUTHOR_EMAIL=<email>
GIT_COMMITTER_NAME=<name>
GIT_COMMITTER_EMAIL=<email>
```

Git gives these variables priority over the image's Git configuration. Keep personal values out of the repository. In Claude Code, the `install-bootstrap` skill prints the four entries with your values.

## Codex Cloud in ChatGPT

1. Add this repository to the environment at `/workspace/coding-agent-config`. Select a revision that contains [`codex.sh`](codex.sh).
2. For restricted network access, select the package manager preset and allow `tuf-repo-cdn.sigstore.dev`. The aube backend in mise uses that host to verify npm package provenance. See the [network findings](docs/research.md#codex-cloud).
3. Put this command in **Install script**. If you chose a different checkout path, change it here.

```bash
#!/bin/bash
set -euo pipefail
exec bash /workspace/coding-agent-config/templates/bootstrap/codex.sh
```

Save the settings so the setup environment can use the network policy. Run the script there and [check the installation](docs/testing.md#codex-cloud). Publish the environment, then start a new task from the published version to check the snapshot.

To pick up changes from this repository, refresh the checkout, run setup again, and publish a new version.

Codex reads the rules in `~/.codex/AGENTS.md` and the shared skills through `~/.agents/skills`. Use `$claude-command git:changelog week` to load a Claude command on demand. See [how Codex loads the files](../../docs/agents/codex.md) for hook trust and the command adapter.

## Claude Code

On [claude.ai/code](https://claude.ai/code), Android, and CI, the repository's `SessionStart` hook fetches the script at startup. The script exits unless Claude Code sets `CLAUDE_CODE_REMOTE=true`.

### Install into a repository

1. In the repository, ask Claude to "bootstrap this repo for the web", or invoke the `install-agent-resources` skill. That goes to the `install-bootstrap` skill, which you can also invoke by its exact name.
2. Choose a settings profile when the skill asks. The table below gives the two profiles.
3. Commit the change to `.claude/settings.json`. The next cloud session that opens the repository runs the hook.

| Profile                | What the skill merges into `.claude/settings.json`                                                                                                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `minimal`, the default | The hook, the `attribution` settings, and the deny list and `disable*` keys of [`settings-minimal.json`](../../dot_claude/settings-minimal.json). These keys apply to everyone who opens the repository with Claude Code. |
| `full`                 | The hook and the `attribution` settings only.                                                                                                                                                                             |

The skill keeps every existing key in the file, and a second run does not add a second hook. The `attribution` settings hide the Claude Code attribution in commits and pull requests.

### Run the bootstrap before Claude Code starts

Claude Code reads settings, builds permission rules, and scans for plugins before the hook runs. To install user settings before this scan, put the following script in the environment's **Setup script** field.

```bash
#!/bin/bash
export CLAUDE_CODE_REMOTE=true BOOTSTRAP_STRICT=1
dir="$HOME/coding-agent-config"
command -v claude >/dev/null || exit 0
[ -d "$dir/.git" ] || git clone --depth 1 https://github.com/hyperfocus1337/coding-agent-config.git "$dir" || exit 1
bash "$dir/templates/bootstrap/claude.sh"
```

Keep the `SessionStart` hook for repositories that also run in environments without this setup script. Both runs can reset the separate clone in `~/coding-agent-config` to `origin/main`. Keep your edits in the project checkout.

### What a session gets

| Part            | Content                                                                                                                                                                                                                                                                                                                                  |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Config          | The whole `~/.claude` (commands, skills, rules, hooks, `CLAUDE.md`), plus `~/.config`, `~/.agents`, `~/.codex`, `~/.omp`, and `~/.pi`.                                                                                                                                                                                                   |
| Hook tools      | ruff, shfmt, terraform, and oxfmt for `format-code`. shellcheck, oxlint, rumdl, tflint, yamllint, and ansible-lint for `lint-code`. Vale for `lint-prose`. pyrefly and tsc for `type-check-code`. dcg for `block-destructive-commands`, which is off, see [The destructive command guard is off](#the-destructive-command-guard-is-off). |
| Runtimes        | node and pnpm.                                                                                                                                                                                                                                                                                                                           |
| CLI tools       | The tools that [`rules/tools.md`](../../dot_claude/rules/tools.md) names as preinstalled: yq, fd, mlr (Miller), http (HTTPie), csvkit, and sponge and ts from moreutils. Also just, for the recipes of a repository, and ast-grep, for the ast-grep plugin.                                                                              |
| Skills          | The APM skill bundles of the root [`apm.yml`](../../apm.yml).                                                                                                                                                                                                                                                                            |
| MCP server      | context7.                                                                                                                                                                                                                                                                                                                                |
| Language server | None. Claude Code starts no language server in a cloud session, see [Language servers do not start](#language-servers-do-not-start).                                                                                                                                                                                                     |

The bootstrap skips these parts, because they would push a hook that runs in every session past 5 minutes:

- The user-scope Claude plugins from the marketplace, the `scope: user` rows of the [`install-plugins` catalog](../../dot_claude/skills/install-plugins/assets/plugins.json). So a cloud session does not have the skills that these plugins provide.
- The playwright browser binaries.
- The statusline.

For the split between the chezmoi layer and the APM layer, see the root [README.md](../../README.md).

#### Get the full environment

If a cloud session needs the plugins, the standalone skills, and the playwright browsers too, run the complete chain once the session has started:

```bash
~/coding-agent-config/scripts/extensions/install.sh
```

It is the same entry point that `just extensions` runs locally.

#### The destructive command guard is off

The bootstrap turns off the [`block-destructive-commands`](../../dot_claude/hooks/block-destructive-commands/README.md) hook for all agents that read the same global Git configuration in this Claude Code environment. dcg then checks no command, so the agent can run `git reset --hard`, `git push --force`, `rm -rf`, and `git commit --no-verify` without a block. The other agent hooks stay on.

To turn the guard on in one session, type `/toggle-hook --global block-destructive-commands`. The bootstrap turns it off again at the next session start. See [The destructive command guard is off](docs/implementation.md#the-destructive-command-guard-is-off) for how it works and what it costs.

### MCP servers and secrets

The context7 MCP server reads its key from the variable `CONTEXT7_API_KEY`. Set it in the environment settings before the session starts. Without it the server still registers, and its requests go without a key.

To add project-scoped MCP servers, install them in the project with the `install-mcp` skill, and set the variables that they name in the environment settings. The catalog is in [`docs/scope/mcp-servers.md`](../../docs/scope/mcp-servers.md), and [`docs/mcp/enabling/web.md`](../../docs/mcp/enabling/web.md) tells how to enable MCP on each platform.

### Language servers do not start

Claude Code starts no plugin language server in a cloud session. The session has no LSP tool, so the agent gets no diagnostics and no code navigation. The [code intelligence documentation](https://code.claude.com/docs/en/plugins/code-intelligence) states this limit.

So the bootstrap installs no language server plugin. An earlier version installed the pyright LSP as a plugin, and Claude Code loaded it but did not start the server. See [Claude Code](docs/research.md#claude-code) for the evidence.

The agent uses the command-line tools in place of the LSP, as [`rules/tools.md`](../../dot_claude/rules/tools.md) tells it: `rg` and `ast-grep` for references, `pyright` for Python types, and `tsc` for TypeScript types. The `type-check-code` hook also runs pyrefly and tsc.

### Check a session

Check the hook output and the setup log for failures.

- A `WARN:` line names a part that did not install, for example `WARN: Cloud tool check failed: ...`. The other parts still install.
- With the setup script, a warning makes the setup fail. The session still starts: Claude Code tells the agent that the script failed, and saves the end of its output in `~/.claude/environment-manager/setup-script-failed`.

To run the bootstrap again in a session, use the local copy.

```bash
bash ~/coding-agent-config/templates/bootstrap/claude.sh
```

## Files

| File                                                                             | Purpose                                                                                                               |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| [`claude.sh`](claude.sh)                                                         | Claude Code hooks fetch this exact path. See [the hook](docs/implementation.md#the-hook).                             |
| [`codex.sh`](codex.sh)                                                           | Codex Cloud runs this file from the checkout.                                                                         |
| [`lib/bootstrap.sh`](lib/bootstrap.sh)                                           | Both platforms and Docker use the same tool installer and checks.                                                     |
| [`tools/mise.toml`](tools/mise.toml)                                             | Both scripts use these tool versions.                                                                                 |
| [`tools/mise.lock`](tools/mise.lock), [`tools/.mise/locks/`](tools/.mise/locks/) | Download URLs, checksums, and dependency locks. See [Change the pins](../../scripts/cloud/README.md#change-the-pins). |
| [Implementation](docs/implementation.md)                                         | Shared dependencies and the steps for each platform.                                                                  |
| [Research](docs/research.md)                                                     | Network and runtime observations by platform.                                                                         |
| [Testing](docs/testing.md)                                                       | Checks for each script and the shared tools.                                                                          |
