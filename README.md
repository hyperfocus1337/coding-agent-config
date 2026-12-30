# coding-agent-config

Claude Code, pi, omp, Codex, and Freehand share one configuration. Write a rule, hook, command, or skill once. Install it on the macOS host, in the sandbox, or in a Claude Code or Codex Cloud environment.

Without a shared source, each agent and each machine keeps its own copy of the configuration, and the copies drift. Here, each agent reads the same files in `~/.claude`, and each hook has one TypeScript core with a thin adapter for each agent.

## What is in the repository

| Part            | What you get                                                                                                                                                  | Read more                                                                |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Rules           | 4 standing instructions, about 1,350 words in total: how to write, which tool to use, how much code to build, and how to handle secrets                       | [`dot_claude/rules`](dot_claude/rules/README.md)                         |
| Hooks           | 8 agent hooks and 3 git hooks. They format, lint, and type-check each change, and they block destructive commands, banned CLI tools, and commits with secrets | [`dot_claude/hooks`](dot_claude/hooks/README.md)                         |
| Commands        | 73 slash commands in 8 namespaces. One example: `/git:commit:parallel` lets 2 sessions commit on one branch at the same moment                                | [`dot_claude/commands`](dot_claude/commands/README.md)                   |
| Skills          | 14 local skills that load only when a task needs them, and 31 third-party skills that APM gets from git                                                       | [`dot_claude/skills`](dot_claude/skills/README.md), [`apm.yml`](apm.yml) |
| Mods            | 3 Claude Code plugins: a replay of the edits of the last turn, a `ctrl+\` menu of prompt snippets, and a TypeScript language server                           | [`dot_claude/mods`](dot_claude/mods/README.md)                           |
| Output styles   | 4 styles for a whole session: `ELI5`, `Brief`, `Runbook`, and `Sourced`                                                                                       | [`dot_claude/output-styles`](dot_claude/output-styles/README.md)         |
| Launch modes    | `claude*` shell functions that start a session with fewer tools, with a selection of the rules, or with no configuration                                      | [`dot_claude/cli`](dot_claude/cli/README.md)                             |
| Cloud bootstrap | A Claude Code `SessionStart` hook and a Codex Cloud install script share the same tools, rules, hooks, and skills                                             | [`templates/bootstrap`](templates/bootstrap/README.md)                   |
| Herdr app       | The keys, the compact layout, and 12 mods of the [Herdr](https://github.com/herdrdev/herdr-app) terminal app on macOS                                         | [`dot_config/herdr-app`](dot_config/herdr-app/README.md)                 |
| Rex             | The Herdr keys that Rex has an action for, for the Rex terminal app on macOS                                                                                  | [`dot_config/rex`](dot_config/rex/README.md)                             |

[`dot_claude/README.md`](dot_claude/README.md) is the index of everything that lands in `~/.claude`, the settings included.

## One source, five agents

Claude Code owns the file layout. The other 4 agents load the same files, so a rule or a hook has one copy.

| Agent       | How it gets the configuration                                                                                                     | Read more                                                                                |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Claude Code | chezmoi renders `dot_claude/` to `~/.claude`                                                                                      | [`dot_claude`](dot_claude/README.md)                                                     |
| pi          | A symlink to `CLAUDE.md`, and extensions that load the commands, rules, and skills                                                | [`docs/agents/pi.md`](docs/agents/pi.md), [`dot_pi/agent`](dot_pi/agent/README.md)       |
| omp         | Its own discovery of the Claude Code files, a `RULES.md` that chezmoi generates from the rules, and the pi adapter of each hook   | [`docs/agents/omp.md`](docs/agents/omp.md), [`dot_omp`](dot_omp/private_agent/README.md) |
| Codex       | Symlinks, an `AGENTS.md` that chezmoi generates, and one hooks file. A command loads on demand through the `claude-command` skill | [`docs/agents/codex.md`](docs/agents/codex.md), [`dot_codex`](dot_codex/README.md)       |
| Freehand    | A symlink to the skills, a link for each command, and one `pre_bash` hook: the destructive command guard. No `AGENTS.md`          | [`private_dot_freehand`](private_dot_freehand/README.md)                                 |

The hooks show the method. Each hook is one `core.ts` that Claude Code, pi, omp, and Codex share through 3 adapters, so a fix to a formatter or a linter reaches each agent at once. Freehand runs one hook, the destructive command guard. [`docs/hooks`](docs/hooks/README.md) gives the design, the [rules to write a hook](docs/hooks/authoring.md), the [limits of the hook API of each agent](docs/hooks/platforms.md), and the [decisions](docs/hooks/decisions.md). [`docs/hooks/performance`](docs/hooks/performance/README.md) gives the run time of each hook, measured on tool calls replayed from real transcripts.

## Where to run

| Environment                               | How the configuration gets there                                                                                                                             |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| macOS host                                | `just chezmoi`                                                                                                                                               |
| Sandbox of Docker Sandboxes (`sbx`)       | `just chezmoi-sandbox`. The sandbox has its own home directory, because the OS differs from the host                                                         |
| Claude Code on the web, Android, or in CI | The [`install-bootstrap` skill](templates/bootstrap/README.md#claude-code) adds a `SessionStart` hook that runs [`claude.sh`](templates/bootstrap/claude.sh) |
| Codex Cloud in ChatGPT                    | The [environment install script](templates/bootstrap/README.md#codex-cloud-in-chatgpt) runs [`codex.sh`](templates/bootstrap/codex.sh) before publication    |

In this repository, "the sandbox" is the `coding-agent-sandbox` sandbox of [Docker Sandboxes](https://docs.docker.com/ai/sandboxes/), which the coding-agent-sandbox repository creates. It is not the sandbox that Codex starts for its own commands. Records with an older date, such as measurements and decisions, can name the devcontainer that the sandbox replaced.

## Get started

```sh
just extensions     # first install: chezmoi apply, hook dependencies, Claude plugins, APM dependencies
just chezmoi-diff   # preview an apply, with no write
just chezmoi        # apply the repository to $HOME
just update-all     # pull, then refresh the host and the sandbox
```

The `chezmoi`, `apm`, and `extensions` recipes each have a `-sandbox` and an `-all` variant, so you can apply the same state to the host, the sandbox of the coding-agent-sandbox repository, or both. A `-sandbox` recipe needs a sandbox that runs, and does not start a stopped one. Run `just` with no arguments to list every recipe.

## How the install works

Two tools do the install, and each covers a different layer.

- **chezmoi** installs the files. The repository root is a [chezmoi](https://www.chezmoi.io/) source directory, so `dot_claude/` becomes `~/.claude`, `dot_config/` becomes `~/.config`, and `dot_pi/` becomes `~/.pi`. The scripts in [`.chezmoiscripts`](.chezmoiscripts/.README.md) then install the agent binaries and the tools that the hooks need.
- **APM** (agent package manager) installs the third-party skills from git. [`apm.yml`](apm.yml) is the manifest. No lockfile is committed, so each install resolves each reference to the newest upstream version. A secret is not in the manifest: the install reads it from the environment.

[`docs/sources/channels.md`](docs/sources/channels.md) maps every channel through which a skill reaches an agent: local files, plugins, standalone CLIs, and the APM bundle. [`scripts/extensions`](scripts/extensions/README.md) documents the installer.

## Find an answer

| Question                                                                | Page                                                                                                                                                                 |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Which installed tool fits this phase of the work?                       | [`sdlc/phases.md`](docs/sdlc/phases.md)                                                                                                                              |
| Where did this command or skill come from?                              | [`sources/inventory.md`](docs/sources/inventory.md), [`sources/tracing.md`](docs/sources/tracing.md)                                                                 |
| Does a resource belong in every session, or in one repository?          | [`scope/skills.md`](docs/scope/skills.md), [`scope/plugins.md`](docs/scope/plugins.md), [`scope/mcp-servers.md`](docs/scope/mcp-servers.md)                          |
| How do I turn an MCP server on or off?                                  | [`mcp/enabling`](docs/mcp/enabling/), [`mcp/disabling-servers.md`](docs/mcp/disabling-servers.md)                                                                    |
| What does a session load before it does any work, and what is the cost? | [`research/context/instruction-load.md`](docs/research/context/instruction-load.md), [`research/context/disabled-tools.md`](docs/research/context/disabled-tools.md) |
| How can 2 sessions commit on one branch in one checkout?                | [`research/commands/parallel-commits.md`](docs/research/commands/parallel-commits.md)                                                                                |
| What does a hook not cover yet?                                         | [`hooks/gaps.md`](docs/hooks/gaps.md)                                                                                                                                |
| How do sessions keep running while the Mac is locked?                   | [`runtime/macos-sleep.md`](docs/runtime/macos-sleep.md)                                                                                                              |

[`docs/README.md`](docs/README.md) lists every page, the 19 research pages included. A research page records what was true when it was measured, so check its date.

## Change the configuration

Edit the source in this repository, not the installed file in `$HOME`: the next apply overwrites an edit there.

```sh
just check-changed  # lint-code, Vale, and oxfmt on the changed and untracked files
just hooks-check    # type-check the hooks and run the test of each one
just chezmoi-all    # apply to the host and the sandbox
```

## Structure

```
.
├── apm.yml           # Manifest of the third-party skills that APM installs
├── Justfile          # Install, sync, check, and publish recipes
├── .chezmoiscripts/  # Scripts that chezmoi runs on apply: binaries, language server, APM, Freehand commands
├── dot_claude/       # ~/.claude: rules, commands, skills, hooks, mods, output styles, launch modes
├── dot_pi/           # ~/.pi: settings, the AGENTS.md symlink, and the extensions
├── dot_omp/          # ~/.omp: config and the generated RULES.md
├── dot_codex/        # ~/.codex: AGENTS.md, the hooks file, and the claude-command skill
├── dot_agents/       # ~/.agents: the skills symlink that Codex reads
├── private_dot_freehand/  # ~/.freehand: the pre_bash hook and the skills symlink
├── dot_config/       # ~/.config: git hooks, Vale styles, dcg rule packs, fish functions, statusline
├── dot_local/        # ~/.local/bin: the rm guard, Linux only
├── scripts/          # check/, inspect/, catalog/, extensions/, cloud/, publish/
├── templates/        # bootstrap/: Claude Code and Codex Cloud setup
└── docs/             # Guides, hook design, and research
```

Each directory has a README that documents it: [`dot_config`](dot_config/README.md), [`dot_config/vale`](dot_config/vale/README.md), [`dot_config/dcg`](dot_config/dcg/README.md), [`dot_local/bin`](dot_local/bin/README.md), [`scripts/check`](scripts/check/README.md), [`scripts/inspect`](scripts/inspect/README.md), [`scripts/catalog`](scripts/catalog/README.md), [`scripts/cloud`](scripts/cloud/README.md), and [`scripts/publish`](scripts/publish/README.md).
