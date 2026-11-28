# Herdr mods

chezmoi manages these mods in `~/.config/herdr-app/mods/`. Herdr writes the other mod folders there itself (the shipped mods), and rewrites them on every start.

| Mod                                | Keys                | What it does                                                       |
| ---------------------------------- | ------------------- | ------------------------------------------------------------------ |
| [focus-last](focus-last/README.md) | `` ⌥` ``, `` ⌘⌥` `` | goes back to the previous space or tab, like cmux Focus Last       |
| [move-space](move-space/README.md) | ⌃⇧↑ ⌃⇧↓             | moves the shown space one place up or down                         |
| [reopen-tab](reopen-tab/README.md) | ⌘⇧T                 | opens the last closed tab again, with its folder and command       |
| [spaces-git](spaces-git/README.md) | none                | a clone of the shipped `spaces` mod that shows uncommitted changes |
| [tabs-emacs](#tabs-emacs)          | none                | a clone of the shipped `tabs` mod that shows the Doom buffer name  |

## Kept window mods

focus-last, move-space and reopen-tab have `"place": "none"`. One copy of each runs in a kept, invisible window, and the commands in `../keys.json` reach it through `nextCommand()`. The same rules apply to all three:

- Run `herdr-app do mod.open --name <mod>` once after the first install. Herdr then opens the window again at each start.
- A layout switch closes the window, so the keys do nothing in another layout. Switch back, or run `mod.open` again.
- State lives in memory. A restart, a layout switch or a `mod.open` clears it, because the new window replaces the open one.
- `herdr-app status` lists the window under `overlays` with the mod name.

## Check

`herdr-app check ~/.config/herdr-app/mods/<mod>` loads the mod and runs its self-check. Run it after each edit to `main.js`. The check gives an empty `terminals()`, so live fields such as `foreground` need a test in the running app.

## tabs-emacs

The `tabs` block of `../layouts/compact.json` uses `tabs-emacs`, a `mod.clone` of the shipped `tabs` mod (Herdr 0.1.18). The shipped mod shows the live terminal title only for an agent, so a Doom tab showed `emacsclient`. The clone also takes a title in the Doom form `<buffer> – Doom Emacs`, with an optional ` [<daemon>]` after it, and shows only the buffer name. A tab that you named with `tab.rename` keeps its name.

`herdr-app check ~/.config/herdr-app/mods/tabs-emacs` runs a self-check of this rule. If you change `frame-title-format` in `dot_doom.d/config.org`, also change the `EMACS` pattern in `tabs-emacs/main.js`.

Herdr does not update a clone. After a Herdr upgrade, compare `cloned_from.version` in `tabs-emacs/mod.json` with the shipped `tabs` mod and copy its changes by hand.

## Writing a mod

Things that the Herdr docs do not show, found while writing reopen-tab:

- A kept window renders only when `spaces()` changes, not when a terminal changes. To render on a timer, use `cx.timer.every(ms, (cx) => cx.notify())`, as the shipped `agents` mod does.
- `writeTextFile` creates a file but does not overwrite a file that exists. Give each debug dump a new file name.
- Herdr runs a `tab.new` argv as `fish -lic 'command $argv[2..]; exec $argv[1] -li' fish <argv>`. The program gets no process group of its own, so the `foreground` of the terminal is that fish. `ps -o pid=,comm= -g <pgid>` shows the real program.
- Herdr docks each new mod folder that it sees into the shown layout file, also with `"place": "none"`. Before you delete a test mod folder, remove its blocks from `../layouts/compact.json`, or run `chezmoi apply --force ~/.config/herdr-app/layouts/compact.json`. Otherwise the layout shows a red "did not load" column.
