# Web bootstrap pack

This pack brings the coding-agent-config environment into a Claude Code cloud session. A repository that you open on [claude.ai/code](https://claude.ai/code), on Android, or in CI then gets the same skills, commands, rules, hooks, and MCP servers as a local machine. It does not install the marketplace plugins.

A cloud session starts from a minimal base image, with none of the config in this repository. The pack adds a `SessionStart` hook to your repository. The hook runs [`bootstrap.sh`](bootstrap.sh) at the start of every session, and the script installs the config before the agent starts work. On a local machine the script does nothing, so the hook is harmless for anyone who also opens the repository locally.

This file tells you how to use the pack. The [`docs`](docs/) folder is for a person who changes the script, see [Files](#files).

## Install into a repository

1. In the repository, ask Claude to "bootstrap this repo for the web", or invoke the `install-agent-resources` skill. That goes to the `install-bootstrap` skill, which you can also invoke by its exact name.
2. Choose a settings profile when the skill asks. The table below gives the two profiles.
3. Commit the change to `.claude/settings.json`. The next cloud session that opens the repository runs the hook.

| Profile                | What the skill merges into `.claude/settings.json`                                                                                                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `minimal`, the default | The hook, the `attribution` settings, and the deny list and `disable*` keys of [`settings-minimal.json`](../../dot_claude/settings-minimal.json). These keys apply to everyone who opens the repository with Claude Code. |
| `full`                 | The hook and the `attribution` settings only.                                                                                                                                                                             |

The skill keeps every existing key in the file, and a second run does not add a second hook. The `attribution` settings hide the Claude Code attribution in commits and pull requests.

That is all the repository needs. It gets no copy of the bootstrap script, so there is nothing to keep in sync: each session fetches the latest version from this repository.

## What a session gets

| Part            | Content                                                                                                                                                                                                                                                                                                                                  |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Config          | The whole `~/.claude` (commands, skills, rules, hooks, `CLAUDE.md`), plus `~/.config`, `~/.agents`, `~/.codex`, `~/.omp`, and `~/.pi`.                                                                                                                                                                                                   |
| Hook tools      | ruff, shfmt, terraform, and oxfmt for `format-code`. shellcheck, oxlint, rumdl, tflint, yamllint, and ansible-lint for `lint-code`. Vale for `lint-prose`. pyrefly and tsc for `type-check-code`. dcg for `block-destructive-commands`, which is off, see [The destructive command guard is off](#the-destructive-command-guard-is-off). |
| Runtimes        | node and pnpm.                                                                                                                                                                                                                                                                                                                           |
| CLI tools       | The tools that [`rules/tools.md`](../../dot_claude/rules/tools.md) names as preinstalled: fd, mlr (Miller), http (HTTPie), csvkit, and sponge and ts from moreutils. Also just, for the recipes of a repository, and ast-grep, for the ast-grep plugin.                                                                                  |
| Skills          | The APM skill bundles of the root [`apm.yml`](../../apm.yml).                                                                                                                                                                                                                                                                            |
| MCP server      | context7.                                                                                                                                                                                                                                                                                                                                |
| Language server | None. Claude Code starts no language server in a cloud session, see [Language servers do not start](#language-servers-do-not-start).                                                                                                                                                                                                     |

The bootstrap skips these parts, because they would push a hook that runs in every session past 5 minutes:

- The user-scope Claude plugins from the marketplace, the `scope: user` rows of the [`install-plugins` catalog](../../dot_claude/skills/install-plugins/assets/plugins.json). So a cloud session does not have the skills that these plugins provide.
- The playwright browser binaries.
- The statusline.

For the split between the chezmoi layer and the APM layer, see the root [README.md](../../README.md).

### Get the full environment

If a cloud session needs the plugins, the standalone skills, and the playwright browsers too, run the complete chain once the session has started:

```bash
~/coding-agent-config/scripts/extensions/install.sh
```

It is the same entry point that `just extensions` runs locally.

### The destructive command guard is off

The bootstrap turns off the [`block-destructive-commands`](../../dot_claude/hooks/block-destructive-commands/README.md) hook in every cloud session, for Claude Code, Codex, pi, and omp. dcg then checks no command, so the agent can run `git reset --hard`, `git push --force`, `rm -rf`, and `git commit --no-verify` without a block. The other agent hooks stay on.

To turn the guard on in one session, type `/toggle-hook --global block-destructive-commands`. The bootstrap turns it off again at the next session start. See [The destructive command guard is off](docs/implementation.md#the-destructive-command-guard-is-off) for how it works and what it costs.

## Set up the cloud environment

These settings go in the environment settings of the platform, not in the repository. All three are optional.

### MCP servers and secrets

The context7 MCP server reads its key from the variable `CONTEXT7_API_KEY`. Set it in the environment settings before the session starts. Without it the server still registers, and its requests go without a key.

To add project-scoped MCP servers, install them in the project with the `install-mcp` skill, and set the variables that they name in the environment settings. The catalog is in [`docs/scope/mcp-servers.md`](../../docs/scope/mcp-servers.md), and [`docs/mcp/enabling/web.md`](../../docs/mcp/enabling/web.md) tells how to enable MCP on each platform.

### Git identity

A cloud session does not get your local git identity. Set these variables in the environment settings, with the values from `git config user.name` and `git config user.email` in the repository:

```text
GIT_AUTHOR_NAME=<name>
GIT_AUTHOR_EMAIL=<email>
GIT_COMMITTER_NAME=<name>
GIT_COMMITTER_EMAIL=<email>
```

Git reads these variables before any config file, so they also override an identity that the cloud image sets. Do not put them in the repository's `.claude/settings.json`: its `env` applies to every teammate and to local sessions too. The environment settings apply to an environment, not to a repository, so a second identity needs a second environment. The `install-bootstrap` skill prints these lines with your values.

### Language servers do not start

Claude Code starts no plugin language server in a cloud session. The session has no LSP tool, so the agent gets no diagnostics and no code navigation. The [code intelligence documentation](https://code.claude.com/docs/en/plugins/code-intelligence) states this limit.

So the bootstrap installs no language server plugin. An earlier version installed the pyright LSP as a plugin, and Claude Code loaded it but did not start the server. See [Claude Code](docs/research.md#claude-code) for the evidence.

The agent uses the command-line tools in place of the LSP, as [`rules/tools.md`](../../dot_claude/rules/tools.md) tells it: `rg` and `ast-grep` for references, `pyright` for Python types, and `tsc` for TypeScript types. The `type-check-code` hook also runs pyrefly and tsc.

### Run the bootstrap before Claude Code starts

Claude Code reads its settings, builds the permission rules, and scans for plugins before the `SessionStart` hook runs. So in a session where only the hook ran the bootstrap, the user settings and the plugins that the hook installs are not active. To have them in place at startup, also run the bootstrap from the setup script of the environment, which runs before Claude Code starts:

```bash
#!/bin/bash
export CLAUDE_CODE_REMOTE=true BOOTSTRAP_STRICT=1
dir="$HOME/coding-agent-config"
command -v claude >/dev/null || exit 0
[ -d "$dir/.git" ] || git clone --depth 1 https://github.com/hyperfocus1337/coding-agent-config.git "$dir" || exit 1
bash "$dir/templates/web/bootstrap.sh"
```

Set it in the environment settings under Setup script. Keep the `SessionStart` hook too: it covers an environment without the setup script, and its second run skips what is in place.

## Check a session

The bootstrap prints its progress at session start, and the agent gets these lines as context:

- A `WARN:` line names a part that did not install, for example `WARN: hook tools missing: ...`. The other parts still install.
- With the setup script, a warning makes the setup fail. The session still starts: Claude Code tells the agent that the script failed, and saves the end of its output in `~/.claude/environment-manager/setup-script-failed`.

To run the bootstrap again in a session, use the local copy.

```bash
bash ~/coding-agent-config/templates/web/bootstrap.sh
```

A second run is safe: it skips what is in place.

## Files

| File                                                       | Purpose                                                                                                                                                                        |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`bootstrap.sh`](bootstrap.sh)                             | The installer that the hook fetches. Do not move or rename it, see [The hook](docs/implementation.md#the-hook).                                                                |
| [`tools/mise.toml`](tools/mise.toml)                       | The CLI tools that the script installs, with their versions.                                                                                                                   |
| [`tools/mise.lock`](tools/mise.lock), `tools/.mise/locks/` | The download URL and checksum of each tool, and the locked dependencies of the `npm:` and `pypi:` tools. See [Change the pins](../../scripts/cloud/README.md#change-the-pins). |
| [`docs/implementation.md`](docs/implementation.md)         | How the script works, and the reason for each step.                                                                                                                            |
| [`docs/research.md`](docs/research.md)                     | What a cloud session allows and how each tool behaved there, with dates.                                                                                                       |
| [`docs/testing.md`](docs/testing.md)                       | The checks that exist, and what no check covers.                                                                                                                               |
