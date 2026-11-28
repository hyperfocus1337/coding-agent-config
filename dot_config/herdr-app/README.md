# Herdr app setup

chezmoi manages `keys.json`, the `layouts/compact.json` layout and the `mods/focus-last`, `mods/move-space`, `mods/reopen-tab` and `mods/tabs-emacs` mods (`dot_config/herdr-app/` in the chezmoi source, `~/.config/herdr-app/` on disk). The Herdr app writes all other files in `~/.config/herdr-app` itself, and rewrites `AGENTS.md`, `frame/` and the shipped layouts and mods on every start. Herdr reloads `keys.json` live after `chezmoi apply`. If the file is invalid, Herdr keeps the last good keys and writes the reason to `keys.error`. Check it with `herdr-app status`.

## Layout

`layouts/compact.json` is a copy of the shipped `main` layout (Herdr 0.1.18) with `terminal_padding` set to `[0, 4]` in place of `[14, 12]`: no empty row at the top and bottom of a pane, and 4 px at the left and right sides. The shipped layout sets this value, so `terminal_padding` in `settings.json` has no effect. Herdr does not update a copied layout. After a Herdr upgrade, compare `cloned_from.version` with the shipped `main.json` and copy its changes by hand. The app records the selected layout itself; on a new machine, run `herdr-app do layout.switch --name compact`, then start the focus-last window again (see [Focus last](#focus-last)), because a layout switch closes it.

## Emacs tab titles

The `tabs` block of `layouts/compact.json` uses `mods/tabs-emacs`, a `mod.clone` of the shipped `tabs` mod (Herdr 0.1.18). The shipped mod shows the live terminal title only for an agent, so a Doom tab showed `emacsclient`. The clone also takes a title in the Doom form `<buffer> – Doom Emacs`, with an optional ` [<daemon>]` after it, and shows only the buffer name. A tab that you named with `tab.rename` keeps its name.

`herdr-app check ~/.config/herdr-app/mods/tabs-emacs` runs a self-check of this rule. Herdr does not update a clone: after an upgrade, compare `cloned_from.version` in `mod.json` with the shipped `tabs` mod and copy its changes by hand. If you change `frame-title-format` in `dot_doom.d/config.org`, also change the `EMACS` pattern in `main.js`.

## Keys

The file starts from the Herdr defaults and copies the cmux shortcuts from [../private_cmux/README.md](../private_cmux/README.md). Because the file is edited, a Herdr upgrade no longer adds new default shortcuts to it. Compare it with the defaults in `herdr-app --skill` and add them by hand.

| Keys                          | Action                                               |
| ----------------------------- | ---------------------------------------------------- |
| ⇧← ⇧→                         | `tab.prev`, `tab.next`                               |
| ⇧↑ ⇧↓                         | `space.prev`, `space.next`                           |
| ⌘⇧, ⌘⇧.                       | `tab.move` one place left or right                   |
| ⌃⇧↑ ⌃⇧↓                       | move the space one place up or down (see below)      |
| ⌘1…9                          | `tab.select` (Herdr default)                         |
| ⌥⌘1…9                         | `space.select`, in place of the Herdr default ⌃1…9   |
| ⌘Y ⌘⇧Y ⌘J ⌘⇧J ⌘U ⌘⇧U ⌘S ⌘G ⌘E | `tab.new` with the same commands as the cmux actions |

The commands run as `fish -C '<command>'`, because `cas`, `doom`, `claude` and `pi` are fish functions. When the command stops, the tab stays open in fish. With a plain `argv`, Herdr closes the pane when the program exits.

## Terminal keys

Herdr does not read `~/.config/ghostty/config`. In the Kitty keyboard mode that kkp turns on for Doom, Herdr sends ⌘ as Super, so the `terminal` section sends the text of the Ghostty keybinds for these keys: ⌘X (M-x), ⌘⇧[ ⌘⇧] (C-M-arrow), ⌘↑ ⌘↓ (C-M-S-arrow) and ⌃⇧Tab (C-S-<tab>, Herdr itself sends Shift+Super+Tab). ⌃Tab also has a line, because without it the global `tab.next` binding takes the key. ⌥← ⌥→ and ⌘K have no line: Herdr itself sends the same text as Ghostty for them, as a key log from 2026-11-27 showed. The Karabiner rule `cmux_ctrl_tab.json` acts only while cmux is frontmost, so Herdr gets the real ⌃Tab. Edit a sequence in both files.

## Focus last

`` ⌥` `` goes back to the previous space, like cmux Focus Last, and `` ⌘⌥` `` to the previous tab. How it works and how to start it: [mods/focus-last/README.md](mods/focus-last/README.md).

## Reopen closed tab

⌘⇧T opens the last closed tab again, in its space and at its position, with the folder and running command of its first pane: a typed command goes on the prompt, and Claude and a `cas` agent resume their session. The scrollback does not come back. How it works and how to start it: [mods/reopen-tab/README.md](mods/reopen-tab/README.md).

## Move space

⌃⇧↑ and ⌃⇧↓ move the shown space one place up or down, the same keys as cmux `moveWorkspaceUp`/`Down`. The `mods/move-space` mod adds the command, because `space.move` takes only an absolute index. In cmux, ⌃⇧, ⌃⇧. go to the previous or next sidebar tab in the group, which Herdr does not have, so these keys have no binding in Herdr. How it works and how to start it: [mods/move-space/README.md](mods/move-space/README.md).

## Not ported

Herdr has no command for these cmux bindings: `next`/`prevSidebarTabInGroup`, `jumpToUnread` and `markOldestUnreadAndJumpNext`. A mod can add them.
