# Herdr mods

chezmoi manages these mods in `~/.config/herdr-app/mods/`. Herdr writes the other mod folders there itself (the shipped mods), and rewrites them on every start.

| Mod                                        | Keys                                      | What it does                                                                                        |
| ------------------------------------------ | ----------------------------------------- | --------------------------------------------------------------------------------------------------- |
| [agents-extras](agents-extras/README.md)   | none                                      | a clone of the shipped `agents` mod: the session title on its own line                              |
| [focus-last](focus-last/README.md)         | `` ⌥` ``, `` ⌘⌥` ``                       | goes back to the previous space or tab, like cmux Focus Last                                        |
| [jump-attention](jump-attention/README.md) | ⌘I ⌘⇧I                                    | goes to the next or previous agent that needs you, like cmux Jump to Unread                         |
| [paste-image](paste-image/README.md)       | ⌘V                                        | pastes a clipboard image as a file path, like cmux                                                  |
| [picker-extras](picker-extras/README.md)   | ⌘P                                        | a clone of the shipped `picker` mod: tabs show their tab bar label and icon                         |
| [reopen-tab](reopen-tab/README.md)         | ⌘⇧T                                       | opens the last closed tab again, with its folder and command                                        |
| [spaces-extras](spaces-extras/README.md)   | ⇧↑ ⇧↓ ⌃⇧↑ ⌃⇧↓ ⌃⌥⌘1…9 ⌃⌥⌘[ ⌃⌥⌘] `` ⌃⌥⌘` `` | a clone of the shipped `spaces` mod: folders, sidebar tabs, uncommitted changes, keys in list order |
| [tabs-extras](tabs-extras/README.md)       | none                                      | a clone of the shipped `tabs` mod: Doom buffer names, Copy Tab Name                                 |

## Kept window mods

focus-last, jump-attention, paste-image and reopen-tab have `"place": "none"`. One copy of each runs in a kept, invisible window, and the commands in `../keys.json` reach it through `nextCommand()`. The same rules apply to all four:

- Run `herdr-app do mod.open --name <mod>` once after the first install. Herdr then opens the window again at each start.
- A layout switch closes the window, so the keys do nothing in another layout. Switch back, or run `mod.open` again.
- State lives in memory. A restart, a layout switch or a `mod.open` clears it, because the new window replaces the open one.
- `herdr-app status` lists the window under `overlays` with the mod name.

## Check

`herdr-app check ~/.config/herdr-app/mods/<mod>` loads the mod and runs its self-check. Run it after each edit to `main.js`. The check gives an empty `terminals()`, so live fields such as `foreground` need a test in the running app.

## Writing a mod

Things that the Herdr docs do not show, found while writing reopen-tab:

- A kept window renders only when `spaces()` changes, not when a terminal changes. To render on a timer, use `cx.timer.every(ms, (cx) => cx.notify())`, as the shipped `agents` mod does.
- `writeTextFile` creates a file but does not overwrite a file that exists. Give each debug dump a new file name.
- Herdr runs a `tab.new` argv as `fish -lic 'command $argv[2..]; exec $argv[1] -li' fish <argv>`. The program gets no process group of its own, so the `foreground` of the terminal is that fish. `ps -o pid=,comm= -g <pgid>` shows the real program.
- `overlay.close` does not remove a kept window. To remove the window of a mod that you delete, first replace its `main.js` with a stub whose `init` calls `closeOverlay(props().overlay)`. When the window is gone from `herdr-app status`, delete the folder. A second instance, which links to the mods, loads the stub only at its next start.
- Herdr docks each new mod folder that it sees into the shown layout file, also with `"place": "none"`. Before you delete a test mod folder, remove its blocks from `../layouts/compact.json`, or run `chezmoi apply --force ~/.config/herdr-app/layouts/compact.json`. Otherwise the layout shows a red "did not load" column.
