# fish configuration

Fish sources the files in [`conf.d`](conf.d) at startup.

| File                                | Defines                                                                                                                                                 |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`claude.fish`](conf.d/claude.fish) | `claude` and its launch modes, such as `claude-nohooks` and `claude-vanilla`. See [`dot_claude/cli/docs/modes.md`](../../dot_claude/cli/docs/modes.md). |
| [`pi.fish`](conf.d/pi.fish)         | `pi` without update checks, `pi-code` with only codemode, and `pi-vanilla` without extensions, skills, prompt templates, or context files               |
| [`rumdl.fish`](conf.d/rumdl.fish)   | `RUMDL_CACHE_DIR`, so rumdl writes its cache to `~/.cache/rumdl` and not into the repository                                                            |

`claude.fish` has a bash and zsh version in [`dot_claude/cli/claude.sh`](../../dot_claude/cli/claude.sh).
