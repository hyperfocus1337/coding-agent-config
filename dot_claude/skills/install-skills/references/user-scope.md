# Install a skill at user scope

Steps 4 and 5 of the `install-skills` skill. Do them only after the user confirms the write.

## Install, by channel

| Channel      | What to run                                                                                                                                                       |
| :----------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apm`        | the same `apm install ... --skill ...` command from the config repo root, then `scripts/extensions/apm/install.sh`. A subpath row adds one `git:` entry per skill |
| `local`      | create the skill under `dot_claude/skills/`, then `just chezmoi`                                                                                                  |
| `vendor-cli` | `command` plus `global_args`                                                                                                                                      |

The root `apm.yml` carries its own `targets:` list, today `claude` only. A skill for another harness needs that harness added there, which fans every dep of the manifest out to it.

A `local` skill is already deployed by chezmoi, so user scope means creating it in the config repo, not copying it.

## Record the install in the config repo

Locate the config repo in this order: `$AGENT_CONFIG_REPO`, then `/workspaces/groups/agents/coding-agent-config` if it exists, then ask.

Add or update the row in `<config-repo>/dot_claude/skills/install-skills/references/skills.json`, with `scope: "user"`, a `why`, and a `use_when`. Without the row, `scripts/extensions/skills/install.sh` cannot reproduce a `vendor-cli` skill after a clean rebuild.
