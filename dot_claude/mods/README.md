# mods

Mods are Claude Code plugins that change Claude's own interface or behaviour: a pane, a band above the prompt, a slash command, a hook on tool calls. Each one is a directory with `.claude-plugin/plugin.json` and a hooks module under `hooks/`. `typescript6-lsp` is the exception: it is a plugin with only a language server.

This directory is a local marketplace named `local-mods`. `modify_private_settings.json.tmpl` registers it in `extraKnownMarketplaces` as a `directory` source at `~/.claude/mods`.

Claude Code installs each plugin listed in `enabledPlugins` automatically, so that list has only the mods that must always be on. `typescript6-lsp` is listed, because it replaces an official plugin that was always on. `prompt-snippets` is listed, because its install record disappeared once and the `ctrl+\` key then did nothing. Install each other mod by hand when you want it.

`claude plugin install` also keeps a copy per version under `~/.claude/plugins/cache/local-mods/`. `claude plugin list` reports that a mod is read from `~/.claude/mods`, but a session kept the old code after an edit, a `/reload-plugins` and a restart. Bump the version for each edit, so the copy is refreshed too.

| Mod                                   | Description                                                                                                                                                                                   | Source                                                                                                                   |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| [`replay-theater`](replay-theater/)   | Step through the file edits Claude made in the last turn, one diff at a time.                                                                                                                 | [claude-code-playground](https://github.com/anthropics/claude-code-playground/tree/main/claude-code/mods/replay-theater) |
| [`prompt-snippets`](prompt-snippets/) | Toggle single-purpose prompt rules that are added before or after your next message. Open the menu with `ctrl+\`. Its keys come from [`modify_keybindings.json`](../modify_keybindings.json). | [claude-marketplace](https://github.com/jordyvanvorselen/claude-marketplace/tree/main/plugins/prompt-snippets)           |
| [`typescript6-lsp`](typescript6-lsp/) | Start `typescript-language-server` with a TypeScript 6 fallback, for the `LSP` tool and diagnostics after edits. Replaces the official `typescript-lsp` plugin.                               | this repo                                                                                                                |

## Add a mod

1. Copy the mod into `<name>/`. chezmoi needs a `dot_` prefix for each name that starts with a dot: `.claude-plugin/` becomes `dot_claude-plugin/`. Leave out the mod's `.gitignore` and its `.claude-plugin/types/`, which Claude Code writes on each load.
2. Add an entry to `dot_claude-plugin/marketplace.json` with `"source": "./<name>"`.
3. Run `just chezmoi-all`, then `claude plugin validate ~/.claude/mods/<name>`, then `claude plugin install <name>@local-mods --scope user`. Restart Claude Code.

To change a mod, edit it, bump `version` in its `dot_claude-plugin/plugin.json`, run `just chezmoi-all`, then `claude plugin update <name>@local-mods`, and restart Claude Code.

The `claude plugin` commands reorder the keys in `~/.claude/settings.json`; after you check with `chezmoi diff` that only the order changed, restore it with `chezmoi apply --force ~/.claude/settings.json`.

`.chezmoiignore` keeps each mod's `README.md` and `test/` in the repo only. `claude plugin test` needs a folder with `.claude-plugin/`, so run a mod's tests on a copy of the applied mod:

```bash
t=$(mktemp -d) && rsync -a ~/.claude/mods/<name>/ "$t/" && rsync -a dot_claude/mods/<name>/test/ "$t/test/" && claude plugin test "$t"
```
