# Herdr app setup

chezmoi manages `keys.json`, the `layouts/compact.json` layout and the mods in `mods/` (`dot_config/herdr-app/` in this repository, `~/.config/herdr-app/` on disk). The Herdr app writes all other files in `~/.config/herdr-app` itself, and rewrites `AGENTS.md`, `frame/` and the shipped layouts and mods on every start.

Herdr reloads `keys.json` live after `chezmoi apply`. It drops the key of a mod whose folder does not exist yet, so the `herdr-keys` script in `.chezmoiscripts` touches `keys.json` after an apply that adds or renames a mod. If the file is invalid, Herdr keeps the last good keys and writes the reason to `keys.error`. Check it with `herdr-app status`.

[mods/README.md](mods/README.md) lists the mods, what they do, and the rules that they share. `lib/` holds the source files that more than one mod uses: chezmoi copies them into those mods and does not apply the folder itself (see [lib/README.md](lib/README.md)). [docs/container-terminals.md](docs/container-terminals.md) tells what `hc` in the devcontainer can do, and why its terminals open no tab.

## Layout

`layouts/compact.json` is a copy of the shipped `main` layout (Herdr 0.1.18) with `terminal_padding` set to `[0, 4]` in place of `[14, 12]`: no empty row at the top and bottom of a pane, and 4 px at the left and right sides. The shipped layout sets this value, so `terminal_padding` in `settings.json` has no effect. Herdr does not update a copied layout. After a Herdr upgrade, compare `cloned_from.version` with the shipped `main.json` and copy its changes by hand. The app records the selected layout itself; on a new machine, run `herdr-app do layout.switch --name compact`, then start the mod windows again (see [Kept window mods](mods/README.md#kept-window-mods)), because a layout switch closes them.

The `terminal_menu` of the layout is `compact-menu`, so a right-click in a terminal opens that clone of the shipped menu, with Move to new tab. compact-tabs opens the same clone for a tab, with Move into current tab and Move to space…. [mods/compact-menu/README.md](mods/compact-menu/README.md) tells what a Herdr upgrade needs.

The `toast` of the layout is `compact-toast`, a clone of the shipped toast that also posts a macOS banner when a notification comes while another app is in front. See [mods/compact-toast/README.md](mods/compact-toast/README.md).

The card of the layout in Settings > Look has ten options: Sidebar tabs, Last agent key reaches all tabs, Needs-you keys reach all tabs, Space marks, Git counts, Agent spinners, Picker height, Fold quiet spaces, Picker opens all tabs and Agents above spaces. The READMEs of [compact-spaces](mods/compact-spaces/README.md), [compact-agents](mods/compact-agents/README.md#agents-above-spaces), [focus-last](mods/focus-last/README.md), [jump-attention](mods/jump-attention/README.md) and [picker-extras](mods/picker-extras/README.md) describe them. Herdr saves the selected values in `settings.json`, which chezmoi does not manage.

The layout puts `compact-spaces`, `compact-agents` and `compact-tabs` in place of the shipped `spaces`, `agents` and `tabs` mods. When you pick another layout in Settings > Look, these three mods and the sidebar tabs go away. The theme picker changes only colours. [mods/README.md](mods/README.md) lists which mods belong to the layout and which work in every layout.

## Keys

The file starts from the Herdr defaults and the shortcuts that this config had in cmux. Because the file is edited, a Herdr upgrade no longer adds new default shortcuts to it. Compare it with `defaults/keys.macos.json` of the new release in [herdrdev/herdr-app](https://github.com/herdrdev/herdr-app/blob/master/defaults/keys.macos.json) and add them by hand.

| Keys                          | Action                                                                                                                            |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| ⇧← ⇧→                         | `tab.prev`, `tab.next`                                                                                                            |
| ⇧↑ ⇧↓                         | the space above or below in the list (`compact-spaces`)                                                                           |
| ⌘⇧, ⌘⇧.                       | `tab.move` one place left or right                                                                                                |
| ⌃⇧↑ ⌃⇧↓                       | move the space one place up or down (`compact-spaces`)                                                                            |
| ⌥⇧1…8 ⌥⇧9                     | show sidebar tab 1 to 8, or the last sidebar tab (`compact-spaces`)                                                               |
| ⌥⇧[ ⌥⇧] ⌥⇧← ⌥⇧→               | previous or next sidebar tab (`compact-spaces`)                                                                                   |
| ⌥⇧\`                          | last-shown sidebar tab (`compact-spaces`)                                                                                         |
| ⌃⇧← ⌃⇧→                       | move the shown sidebar tab one place left or right (`compact-spaces`)                                                             |
| ⌥\` ⌘\` ⌥⌘\`                  | go back to the previous space, tab or agent session (`focus-last`)                                                                |
| ⌘⇧T                           | open the last closed tab again (`reopen-tab`)                                                                                     |
| ⌥⌘T                           | move the focused pane of a split tab to a tab of its own (`pane-to-tab`)                                                          |
| ⌥⇧⌘T                          | move the pane of a one-pane tab into the tab on its left, or on its right for the first tab (`pane-to-tab`)                       |
| ⌘[ ⌘] ⌥⌘[ ⌥⌘] ⌥⇧↑ ⌥⇧↓         | the agent session above or below in the sidebar, in the shown sidebar tab (`compact-agents`)                                      |
| ⌘\\                           | the first agent session of the shown sidebar tab (`compact-agents`)                                                               |
| ⌥⌘1…8 ⌥⌘9                     | agent session 1 to 8, or the last one, of the shown sidebar tab (`compact-agents`)                                                |
| ⌘I ⌘⇧I                        | next or previous agent that needs you (`jump-attention`)                                                                          |
| ⌥⌘E                           | the first Doom Emacs pane of the shown space (`jump-attention`)                                                                   |
| ⌘O ⌘⇧O                        | next or previous space with uncommitted changes (`compact-spaces`)                                                                |
| ⌘⇧C                           | copy the label of the shown tab (`compact-tabs`)                                                                                  |
| ⌘V                            | paste; a clipboard image as a file path (`paste-image`)                                                                           |
| ⌘1…8 ⌘9                       | tab 1 to 8, or the last tab when there is no such tab; ⌘9 is always the last tab (`compact-tabs`); `tab.select` in another layout |
| ⌥1…8 ⌥9                       | space 1 to 8, or the last space, of the shown sidebar tab, in list order (`compact-spaces`); `space.select` in another layout     |
| ⌘Y ⌘⇧Y ⌘J ⌘⇧J ⌘U ⌘⇧U ⌘S ⌘G ⌘E | `tab.new`, in the place of the cmux actions                                                                                       |

Every key, also the Herdr defaults that the file keeps, is in [docs/cheatsheet.md](docs/cheatsheet.md). What each rebinding costs in Herdr, macOS and Emacs is in [docs/key-costs.md](docs/key-costs.md), and the free keys for a new action are in [docs/free-keys.md](docs/free-keys.md).

The `compact-spaces`, `compact-agents` and `compact-tabs` keys are in the `layout:compact` section, because only that layout shows these mods. In another layout, ⌘[ ⌘], ⌥⇧↑ ⌥⇧↓, ⌘\\ and ⌥⌘1…9 do the Herdr `agent.prev`, `agent.next` and `agent.select` of the `global` section, ⇧↑ ⇧↓ and ⌥⌘[ ⌥⌘] do the Herdr `space.prev` and `space.next` of the `global` section, ⌥1…9 do `space.select` in Herdr's order, ⌘1…9 do `tab.select`, which shows an error when there is no such tab (there, the 9 keys select number 9, not the last one), ⌥⇧[ ⌥⇧], ⌥⇧← ⌥⇧→, ⌥⇧1…9 and ⌥⇧\` go to the program, and ⌃⇧ with an arrow and ⌘⇧C do nothing.

The commands run as `fish -C '<command>'`, because `cbx`, `doom`, `claude` and `pi` are fish functions. When the command stops, the tab stays open in fish. With a plain `argv`, Herdr closes the pane when the program exits.

## Terminal keys

Herdr does not read `~/.config/ghostty/config`. In the Kitty keyboard mode that kkp turns on for Doom, Herdr sends ⌘ as Super, so the `terminal` section sends the text of the Ghostty keybinds for these keys: ⌘X (M-x), ⌘⇧[ ⌘⇧] (C-M-arrow) and ⌘↑ ⌘↓ (C-M-S-arrow). Edit one of these sequences in both files. ⌃Tab and ⌃⇧Tab also have a line, with the kitty keyboard sequences for C-<tab> and C-S-<tab>: without it the global `tab.next` binding takes ⌃Tab, and Herdr itself sends Shift+Super+Tab for ⌃⇧Tab. ⌥← ⌥→ and ⌘K have no line: Herdr itself sends the same text as Ghostty for them, as a key log from 2026-11-27 showed.

## Not ported

Herdr has no command for these cmux bindings: `next`/`prevSidebarTabInGroup` (⌃⇧, ⌃⇧.) and `markOldestUnreadAndJumpNext`. A mod can add them.
