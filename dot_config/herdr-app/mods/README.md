# Herdr mods

chezmoi manages these mods in `~/.config/herdr-app/mods/`. Herdr writes the other mod folders there itself (the shipped mods), and rewrites them on every start.

Herdr loads a mod only from a folder directly in `mods/`, and a layout names a mod by its folder name (`"content": { "mod": "<folder>" }`). Subfolders such as `mods/compact/spaces/` do not load, so the name gives the split: a mod whose name starts with `compact-` belongs to the `compact` layout, and every other mod works in every layout. Herdr uses the same rule for its Herdr 98 layout: `layouts/win98.json`, `mods/win98/` and `themes/win98.json`. `compact` is a layout, not a theme: Settings > Look > Layout switches it, and the theme picker (Graphite, Ink, Moss) changes only colours.

### Mods of the compact layout

`../layouts/compact.json` puts these mods in its blocks, in place of the shipped `spaces`, `agents` and `tabs` mods. compact-menu is in no block: compact-spaces opens it as the menu of a space, compact-tabs opens it as the menu of a tab, and the layout names it as `terminal_menu`, the right-click menu of a terminal. compact-toast is in no block either: the layout names it as `toast`, the mod that shows notifications. Another layout shows the shipped mods, so these mods and their keys do nothing there.

| Mod                                        | Keys                                                               | What it does                                                                                                                                                  |
| ------------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [compact-agents](compact-agents/README.md) | ⌘[ ⌘] ⌥⇧↑ ⌥⇧↓ ⌘\\ ⌥⌘1…9                                            | a clone of the shipped `agents` mod: the session title on its own line, agent keys that stay in the shown sidebar tab                                         |
| [compact-menu](compact-menu/README.md)     | none                                                               | a clone of the shipped `menu` mod: Move to folder and Move to tab for a space, Move to new tab for a pane, Move into current tab and Move to space… for a tab |
| [compact-spaces](compact-spaces/README.md) | ⇧↑ ⇧↓ ⌃⇧↑ ⌃⇧↓ ⌃⇧← ⌃⇧→ ⌥1…9 ⌥⇧1…9 ⌥⌘[ ⌥⌘] ⌥⇧[ ⌥⇧] ⌥⇧← ⌥⇧→ `` ⌥⇧` `` | a clone of the shipped `spaces` mod: folders, sidebar tabs, uncommitted changes, keys in list order                                                           |
| [compact-tabs](compact-tabs/README.md)     | ⌘⇧C                                                                | a clone of the shipped `tabs` mod: Doom buffer names, Copy tab name                                                                                           |
| [compact-toast](compact-toast/README.md)   | none                                                               | a clone of the shipped `toast` mod: a macOS banner for a notification that comes while another app is in front                                                |

### Mods for every layout

No layout block names these mods. ⌘P opens picker-extras as a popup, and the other six run in a kept window (see below).

| Mod                                        | Keys                          | What it does                                                                                                                 |
| ------------------------------------------ | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| [focus-last](focus-last/README.md)         | `` ⌥` ``, `` ⌘` ``, `` ⌥⌘` `` | goes back to the previous space, tab or agent session, like cmux Focus Last                                                  |
| [jump-attention](jump-attention/README.md) | ⌘I ⌘⇧I ⌥⌘E                    | goes to the next or previous agent that needs you, like cmux Jump to Unread, or to Emacs                                     |
| [pane-to-tab](pane-to-tab/README.md)       | ⌥⌘T ⌥⇧⌘T                      | moves the focused pane of a split tab to a tab of its own, or the pane of a one-pane tab into the tab beside it              |
| [paste-image](paste-image/README.md)       | ⌘V                            | pastes a clipboard image as a file path, like cmux                                                                           |
| [picker-extras](picker-extras/README.md)   | ⌘P                            | a clone of the shipped `picker` mod: tabs show their tab bar label and icon, and a row for each sidebar tab holds its spaces |
| [reopen-tab](reopen-tab/README.md)         | ⌘⇧T                           | opens the last closed tab again, with its folder and command                                                                 |
| [tab-to-space](tab-to-space/README.md)     | none                          | moves a tab into another space, from a dialog that lists the spaces                                                          |

## Shared code

Herdr gives each mod only its own folder, so a mod cannot import a file of another mod. The code that more than one mod uses is in `../lib/`, which belongs to no mod and to no layout. chezmoi does not apply that folder. A mod that uses a file has a one-line template `<file>.tmpl` with an `include` of the lib file, and chezmoi writes the copy into the mod from it. Herdr does the same for its shipped mods: `sheet-side` and `sheet-tabs` each hold a copy of `sidebar.js`.

| File         | Contents                                              | Mods that get a copy                                                                                  |
| ------------ | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `tabs.js`    | the sidebar tabs: their data and the tab of a space   | compact-spaces, compact-agents, compact-menu, focus-last, jump-attention, picker-extras, tab-to-space |
| `tabs-ui.js` | the tabs after a list title, the tab menu, the dialog | compact-spaces, compact-agents                                                                        |
| `folders.js` | the space folders: their data, rules and file         | compact-spaces, compact-menu                                                                          |
| `label.js`   | the label and the icon of a tab                       | compact-tabs, picker-extras                                                                           |
| `status.js`  | the status mark of an agent                           | compact-spaces, compact-agents                                                                        |

Edit the file in `lib/` only, then apply. To use a lib file in one more mod, add its `<file>.tmpl` to that mod and import `./<file>`. The saved state keeps its first names, `compact-spaces.tabs`, `compact-spaces.folders` and the file `compact-spaces.json`, so a mod of another layout that gets a copy reads the same sidebar tabs and folders. In the repository, an editor cannot resolve the import of a copied file, because the copy exists only in `~/.config/herdr-app/mods/`.

## Kept window mods

focus-last, jump-attention, pane-to-tab, paste-image, reopen-tab and tab-to-space have `"place": "none"`. One copy of each runs in a kept, invisible window, and the commands in `../keys.json` reach it through `nextCommand()`. The same rules apply to all six:

- Run `herdr-app do mod.open --name <mod>` once after the first install. Herdr then opens the window again at each start.
- A layout switch closes the window, so the keys do nothing in another layout. Switch back, or run `mod.open` again.
- State lives in memory. A restart, a layout switch or a `mod.open` clears it, because the new window replaces the open one.
- `herdr-app status` lists the window under `overlays` with the mod name.

compact-agents and compact-spaces also have one kept window each, which takes their key commands, so the keys work while the sidebar is hidden. Their layout block opens it at each start, so the first rule does not apply to them.

## Check

`herdr-app check ~/.config/herdr-app/mods/<mod>` loads the mod and runs its self-check. Run it after each edit to `main.js`. The check gives an empty `terminals()`, so live fields such as `foreground` need a test in the running app.

## Writing a mod

Things that the Herdr docs do not show, found while writing reopen-tab:

- A kept window renders only when `spaces()` changes, not when a terminal changes. To render on a timer, use `cx.timer.every(ms, (cx) => cx.notify())`, as the shipped `agents` mod does.
- Herdr does not render a mod while macOS does not show the window, also not after `cx.notify()` (tested with a minimized window). Timers and `nextCommand()` loops keep running, and `agents()` gives the live status there. Work that must happen in that time goes in a timer. Herdr does open the toast mod of the layout in that time, as compact-toast uses.
- `writeTextFile(path, text, expected)` writes only when the file still has the text `expected`, and `null` means that the file must not exist. To overwrite a file, read it with `readTextFile` and give that text as `expected`. A write with an old `expected` rejects.
- Herdr runs a `tab.new` argv as `fish -lic 'command $argv[2..]; exec $argv[1] -li' fish <argv>`. The program gets no process group of its own, so the `foreground` of the terminal is that fish. `ps -o pid=,comm= -g <pgid>` shows the real program.
- `overlay.close` does not remove a kept window. To remove the window of a mod that you delete, first replace its `main.js` with a stub whose `init` calls `closeOverlay(props().overlay)`. When the window is gone from `herdr-app status`, delete the folder. A second instance, which links to the mods, loads the stub only at its next start.
- Herdr docks a new mod folder into the shown layout file the first time it sees the folder, but not when its `mod.json` has `"place": "none"`: pane-to-tab was not docked. The probes of reopen-tab were docked with `"place": "none"`, and a possible cause, not tested, is that Herdr saw each folder before its `mod.json` was there. Make a test mod in another folder and move it into `mods/` when `mod.json` is there. Before you delete a test mod folder, search `../layouts/compact.json` for its name and remove its blocks, or run `just chezmoi --force ~/.config/herdr-app/layouts/compact.json`. Otherwise the layout shows a red "did not load" column.
