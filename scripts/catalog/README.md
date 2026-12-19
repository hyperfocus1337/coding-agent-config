# catalog

[`catalog.py`](catalog.py) prints the skill, plugin, and MCP catalogs of the `install-*` skills as one table. It reads the source files in this repository, not the deployed copies: [`skills.json`](../../dot_claude/skills/install-skills/assets/skills.json), [`plugins.json`](../../dot_claude/skills/install-plugins/assets/plugins.json), and [`servers.json`](../../dot_claude/skills/install-mcp/assets/servers.json). It needs only `python3` and its standard library.

| Command                                     | Result                                                                                                      |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `just catalog`                              | All rows, with a KIND column: `skill`, `plugin`, or `mcp`.                                                  |
| `just catalog figma`                        | The rows that contain the word in any field. One match prints the full row. No match exits 1.               |
| `just catalog -k skill`                     | The rows of one kind.                                                                                       |
| `just catalog -c id,use`                    | Only the named columns, in that order: `kind`, `id`, `scope`, `status`, `use`, `why`, `channel`, `secrets`. |
| `just catalog candidate -k skill -c id,why` | The skills that can move off user scope, with the reason.                                                   |
| `just catalog-pick`                         | The rows in `fzf`, with the reason of each row in the preview. Prints the id of the chosen row.             |
| `just catalog -h`                           | The options.                                                                                                |

`channel` has a value only for skills, and `secrets` only for MCP servers. The other rows show `-`.

[`test/test-catalog.py`](test/test-catalog.py) checks the script against the catalogs: `python3 scripts/catalog/test/test-catalog.py`.
