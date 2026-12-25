# Herdr cheatsheet

> 📖 [Official Herdr macOS default keys](https://github.com/herdrdev/herdr-app/blob/master/defaults/keys.macos.json) and [command reference](https://github.com/herdrdev/herdr-app/blob/master/defaults/AGENTS.md#commands)

Keyboard shortcuts of the Herdr macOS app (Herdr.app 0.1.21), from `~/.config/herdr-app/keys.json`. "Original" lists the defaults that the file keeps. "Modified" lists the keys that the file adds, changes or removes, grouped by the mod in `~/.config/herdr-app/mods` that gives them. A mod whose name starts with `compact-` belongs to the `compact` layout, and every other mod works in every layout. macOS modifiers: `⌘` Command, `⌥` Option, `⌃` Control, `⇧` Shift.

---

## General

### Original

| Shortcut | Action          |
| -------- | --------------- |
| `⇧ ⌘ P`  | Command palette |
| `⌘ ,`    | Open settings   |
| `⌘ /`    | Help            |
| `⇧ ⌘ /`  | Help            |
| `⌘ Q`    | Quit            |
| `⌘ H`    | Hide Herdr      |
| `⌥ ⌘ H`  | Hide others     |
| `⌘ M`    | Minimize window |
| `⌘ =`    | Zoom in         |
| `⌘ +`    | Zoom in         |
| `⌘ -`    | Zoom out        |
| `⌘ 0`    | Zoom reset      |

### Built in

| Shortcut    | Action                                                                                 |
| ----------- | -------------------------------------------------------------------------------------- |
| `⇧ ⌥ ⌃ Esc` | Escape hatch: set the shown layout and `keys.json` aside, go back to the `main` layout |

No entry in `keys.json` can rebind the escape hatch. Herdr renames the files it sets aside to `*.reset-<time>`.

---

## Spaces

### Original

| Shortcut | Action                                       |
| -------- | -------------------------------------------- |
| `⌘ N`    | New space                                    |
| `⇧ F2`   | Rename space                                 |
| `⌥ ⌘ [`  | Previous space (not in the `compact` layout) |
| `⌥ ⌘ ]`  | Next space (not in the `compact` layout)     |

### Modified

#### Without a mod

| Shortcut  | Default   | Action                                         |
| --------- | --------- | ---------------------------------------------- |
| `⌥ 1`-`9` | `⌃ 1`-`9` | Select space 1-9 (not in the `compact` layout) |
| `⇧ ↑`     | `⌥ ⌘ [`   | Previous space (not in the `compact` layout)   |
| `⇧ ↓`     | `⌥ ⌘ ]`   | Next space (not in the `compact` layout)       |

Herdr consumes `⇧ ↑ ↓` before the terminal, so org-mode `S-<up>` and `S-<down>` do not reach Emacs inside Herdr.

#### `compact-spaces` mod

| Shortcut | Default | Action                                  |
| -------- | ------- | --------------------------------------- |
| `⇧ ↑`    | unbound | Previous space in the sidebar list      |
| `⇧ ↓`    | unbound | Next space in the sidebar list          |
| `⇧ ⌃ ↑`  | unbound | Move space one place up                 |
| `⇧ ⌃ ↓`  | unbound | Move space one place down               |
| `⌘ O`    | unbound | Next space with uncommitted changes     |
| `⇧ ⌘ O`  | unbound | Previous space with uncommitted changes |

The `layout:compact` section sends these keys to the mod, so they act only in the `compact` layout. They follow the order of the sidebar list, folders included, and wrap at the end. `⌘ O` and `⇧ ⌘ O` look only at the spaces of the shown sidebar tab. In another layout, `⇧ ⌃ ↑ ↓`, `⌘ O` and `⇧ ⌘ O` do nothing. Herdr consumes `⇧ ⌃ ↑ ↓` before the terminal, so org-mode `C-S-<up>` and `C-S-<down>` do not reach Emacs inside Herdr.

#### `focus-last` mod

| Shortcut  | Default | Action                                                 |
| --------- | ------- | ------------------------------------------------------ |
| `` ⌥ ` `` | unbound | Go back to the previous space of the shown sidebar tab |

#### `picker-extras` mod

| Shortcut | Default | Action                                  |
| -------- | ------- | --------------------------------------- |
| `⌘ P`    | `⌘ P`   | Go to space or tab, with tab bar labels |

The palette entry "Go to space or tab…" still opens the shipped picker. In the `⌘ P` picker, `↑` and `↓` move the selection, `⌃ D` closes the selected tab and `Esc` closes the picker.

---

## Sidebar tabs

Tabs such as Personal and Work above the spaces and agents lists. Each tab shows its own spaces, their folders and the agents in them. Turn them on or off with Sidebar tabs in Settings > Look, in the card of the `compact` layout.

### Modified

#### `compact-spaces` mod

| Shortcut         | Default | Action                                                           |
| ---------------- | ------- | ---------------------------------------------------------------- |
| `⌥ 1`-`8`        | unbound | Show space 1-8 of the shown sidebar tab, in list order           |
| `⌥ 9`            | unbound | Show the last space of the shown sidebar tab                     |
| `⇧ ⌥ 1`-`8`      | unbound | Show sidebar tab 1-8                                             |
| `⇧ ⌥ 9`          | unbound | Show the last sidebar tab                                        |
| `⇧ ⌥ ]`, `⇧ ⌥ →` | unbound | Next sidebar tab                                                 |
| `⇧ ⌥ [`, `⇧ ⌥ ←` | unbound | Previous sidebar tab                                             |
| `` ⇧ ⌥ ` ``      | unbound | Go back to the sidebar tab that showed before, else the next one |
| `⇧ ⌃ ←`          | unbound | Move the shown sidebar tab one place left                        |
| `⇧ ⌃ →`          | unbound | Move the shown sidebar tab one place right                       |

The keys are in the `layout:compact` section and go to the `compact-spaces` mod, so they act only in the `compact` layout. `⇧ ⌥ [ ]`, `⇧ ⌥ ← →` and `⇧ ⌃ ← →` wrap at the end. Herdr consumes the sidebar tab keys before the terminal, so `M-!` to `M-(`, `M-~`, the table column keys `M-S-<left>` and `M-S-<right>` of markdown and org mode, the paragraph keys `M-{` and `M-}`, and `C-S-<left>` and `C-S-<right>`, do not reach Emacs inside Herdr.

### Mouse

| To                                         | Do this                                                                                               |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| Show a tab                                 | Click it                                                                                              |
| Put a space in a tab                       | Drag the space onto the tab                                                                           |
| Put a folder in a tab, with all its spaces | Drag the folder onto the tab, or right-click the folder and select the tab under Move to tab          |
| Put the tabs in order                      | Drag a tab onto another tab: it takes that place                                                      |
| Move a tab one place                       | Press `⇧ ⌃ ←` or `⇧ ⌃ →` for the shown tab, or right-click the tab and select Move left or Move right |
| Make, rename or delete a tab               | Right-click a tab                                                                                     |

A tab drag works in the Spaces header and in the Agents header. A new space goes in the tab that shows. When a space from another tab comes in front, for example from `⌘ P` or `⌘ I`, its tab shows. A tab that does not show has a dot when a space in it needs you or is done.

---

## Tabs

### Original

| Shortcut  | Action                                       |
| --------- | -------------------------------------------- |
| `⌘ T`     | New tab                                      |
| `F2`      | Rename tab                                   |
| `⌘ 1`-`9` | Select tab 1-9 (not in the `compact` layout) |
| `⌃ Tab`   | Next tab (not in a terminal, see below)      |
| `⇧ ⌃ Tab` | Previous tab (not in a terminal, see below)  |

### Modified

#### Without a mod

| Shortcut | Default | Action                        |
| -------- | ------- | ----------------------------- |
| `⇧ →`    | `⇧ ⌘ ]` | Next tab                      |
| `⇧ ←`    | `⇧ ⌘ [` | Previous tab                  |
| `⇧ ⌘ .`  | unbound | Move tab one place right      |
| `⇧ ⌘ ,`  | unbound | Move tab one place left       |
| `⇧ ⌘ W`  | `⌘ W`   | Close tab, with all its panes |

`⇧ ⌘ [ ]`, `⌃ Tab` and `⇧ ⌃ Tab` go to the program in a terminal (see [Terminal](#terminal)). Herdr consumes `⇧ ← →` before the terminal, so org-mode `S-<left>` and `S-<right>` do not reach Emacs inside Herdr.

#### `reopen-tab` mod

| Shortcut | Default | Action                                                  |
| -------- | ------- | ------------------------------------------------------- |
| `⇧ ⌘ T`  | unbound | Reopen the last closed tab, with its folder and command |

A Claude tab comes back with its own session (`--resume <session>`) and without its first task, so the task does not run a second time.

#### `focus-last` mod

| Shortcut  | Default | Action                                         |
| --------- | ------- | ---------------------------------------------- |
| `` ⌘ ` `` | unbound | Go back to the previous tab of the shown space |

macOS has "Move focus to next window" on `` ⌘ ` ``, but Herdr gets the key first.

#### `compact-tabs` mod

| Shortcut  | Default   | Action                                                                |
| --------- | --------- | --------------------------------------------------------------------- |
| `⌘ 1`-`8` | `⌘ 1`-`8` | Tab 1-8 of the shown space, or the last tab when there is no such tab |
| `⌘ 9`     | `⌘ 9`     | Last tab of the shown space                                           |
| `⇧ ⌘ C`   | unbound   | Copy the label of the shown tab                                       |

The keys are in the `layout:compact` section, so they act only in the `compact` layout. When `⌘ 1`-`8` opens the last tab instead, a toast tells you so and goes away after 2 seconds. After `⇧ ⌘ C`, a toast shows the copied text.

#### `tab-to-space` mod

| To                             | Do this                                                                                 |
| ------------------------------ | --------------------------------------------------------------------------------------- |
| Move a tab to another space    | In the `compact` layout, right-click the tab and select Move to space…                  |
| Move the shown tab             | Press `⇧ ⌘ P` and run Move tab to space…                                                |
| Select the space in the dialog | Type to filter, press `↑` or `↓`, then `↩`, or click the space. `Esc` closes the dialog |

The mod has no key. The programs and their scrollback go with the tab, and the shown space stays. A click on the toast goes to the tab. A split tab arrives with its panes side by side.

---

## Panes and focus

### Original

| Shortcut  | Action           |
| --------- | ---------------- |
| `⌘ D`     | Split right      |
| `⇧ ⌘ D`   | Split down       |
| `⇧ ⌘ ↩`   | Toggle pane zoom |
| `⌥ ⌘ ↑`   | Focus up         |
| `⌥ ⌘ ↓`   | Focus down       |
| `⌥ ⌘ ←`   | Focus left       |
| `⌥ ⌘ →`   | Focus right      |
| `⇧ ⌥ ⌘ ↑` | Swap pane up     |
| `⇧ ⌥ ⌘ ↓` | Swap pane down   |
| `⇧ ⌥ ⌘ ←` | Swap pane left   |
| `⇧ ⌥ ⌘ →` | Swap pane right  |

### Modified

#### Without a mod

| Shortcut | Default | Action                                  |
| -------- | ------- | --------------------------------------- |
| `⌘ W`    | `⇧ ⌘ W` | Close the focused pane, such as a split |

#### `jump-attention` mod

| Shortcut | Default | Action                                             |
| -------- | ------- | -------------------------------------------------- |
| `⌥ ⌘ E`  | unbound | Go to the first Doom Emacs pane of the shown space |

The mod takes the first pane whose title ends in `Doom Emacs`, Magit frames included, in tab order and then in pane order. When no pane of the shown space matches, nothing happens.

#### `pane-to-tab` mod

| Shortcut  | Default | Action                                                   |
| --------- | ------- | -------------------------------------------------------- |
| `⌥ ⌘ T`   | unbound | Move the focused pane of a split tab to a tab of its own |
| `⇧ ⌥ ⌘ T` | unbound | Move the pane of a one-pane tab into the tab beside it   |

The program and its scrollback go with the pane. The new tab comes directly after the tab of the split and gets focus. In a tab with one pane, nothing happens. In the `compact` layout, a right-click in the pane has the same action as Move to new tab.

`⇧ ⌥ ⌘ T` is the reverse: the pane goes to the right of the focused pane of the tab on the left, and its tab goes away. The first tab goes into the tab on its right. The name that you gave the tab becomes the name of the pane. In a tab with 2 or more panes, nothing happens.

In the `compact` layout, a right-click on the shown tab or in its pane has the same action as Move into left tab or Move into right tab. A right-click on another tab has Move into current tab, which puts that tab into the shown tab.

---

## Agents

### Original

| Shortcut | Action                                       |
| -------- | -------------------------------------------- |
| `⌘ ]`    | Next agent (not in the `compact` layout)     |
| `⌘ [`    | Previous agent (not in the `compact` layout) |

### Modified

#### Without a mod

| Shortcut    | Default | Action                                                     |
| ----------- | ------- | ---------------------------------------------------------- |
| `⇧ ⌥ ↑`     | `⌘ [`   | Previous agent (not in the `compact` layout)               |
| `⇧ ⌥ ↓`     | `⌘ ]`   | Next agent (not in the `compact` layout)                   |
| `⌘ \`       | unbound | First agent (not in the `compact` layout)                  |
| `⌥ ⌘ 1`-`9` | unbound | Agent 1-9 of the agents list (not in the `compact` layout) |

Herdr consumes `⇧ ⌥ ↑ ↓` before the terminal, so the table row keys `M-S-<up>` and `M-S-<down>` of markdown and org mode do not reach Emacs inside Herdr.

#### `compact-agents` mod

| Shortcut                | Default | Action                                  |
| ----------------------- | ------- | --------------------------------------- |
| `⌘ ]`, `⌥ ⌘ ]`, `⇧ ⌥ ↓` | `⌘ ]`   | Next agent of the shown sidebar tab     |
| `⌘ [`, `⌥ ⌘ [`, `⇧ ⌥ ↑` | `⌘ [`   | Previous agent of the shown sidebar tab |
| `⌘ \`                   | unbound | First agent of the shown sidebar tab    |
| `⌥ ⌘ 1`-`8`             | unbound | Agent 1-8 of the shown sidebar tab      |
| `⌥ ⌘ 9`                 | unbound | Last agent of the shown sidebar tab     |

The `layout:compact` section sends these keys to the mod, so they act only in the `compact` layout. They follow the order of the agents list and stay in the shown sidebar tab. `⌘ [ ]`, `⌥ ⌘ [ ]` and `⇧ ⌥ ↑ ↓` wrap at the end. In the `compact` layout, `⌥ ⌘ [ ]` do not go to the previous or next space: use `⇧ ↑ ↓`.

#### `jump-attention` mod

| Shortcut | Default | Action                                                          |
| -------- | ------- | --------------------------------------------------------------- |
| `⌘ I`    | unbound | Go to the agent that needs you, most recent change first        |
| `⇧ ⌘ I`  | unbound | Go to the agent that needs you, oldest change first (step back) |

The mod works like cmux "Jump to unread". Each press goes to the next agent that is `blocked` or `done`, and wraps at the end. The keys go to the agents of every sidebar tab. To keep them in the shown sidebar tab, turn off Needs-you keys reach all tabs in Settings > Look, in the card of the `compact` layout.

#### `focus-last` mod

| Shortcut    | Default | Action                                                         |
| ----------- | ------- | -------------------------------------------------------------- |
| `` ⌥ ⌘ ` `` | unbound | Go back to the previous agent session of the shown sidebar tab |

Two presses switch back and forth. From a pane with no agent, such as Emacs or fish, the key goes to the agent session that you left last. An agent session that ended, or that is in another sidebar tab, is skipped. To let the key go to the agent sessions of every sidebar tab, turn on Last agent key reaches all tabs in Settings > Look, in the card of the `compact` layout.

#### `compact-toast` mod

The mod has no keys. It posts a macOS banner for a Herdr notification, such as "Codex needs you" or "Claude Code finished", that comes while another app is in front. macOS shows the banners as Script Editor, and a click on a banner opens Script Editor, not the agent.

---

## Layout and sidebar

### Original

| Shortcut | Action         |
| -------- | -------------- |
| `⌘ B`    | Toggle sidebar |
| `⇧ ⌘ L`  | Switch layout  |

### Options of the `compact` layout

Set these options in Settings > Look, in the card of the `compact` layout. When you pick another layout there, the `compact-` mods, their keys and the sidebar tabs go away.

| Option         | Values                                            | Effect                                                                                                                              |
| -------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Sidebar tabs   | on (default), off                                 | Tabs above the spaces and agents lists. Off, the lists show every space                                                             |
| Git counts     | All (default), Files, Lines, Added, Deleted, None | The uncommitted changes that a space row shows: changed files, added lines, deleted lines                                           |
| Agent spinners | on (default), off                                 | A spinner for a working agent in the agents list, the tab bar, a folded folder and the `⌘ P` list. Off, a dot in the working colour |
| Picker height  | 320 (default), 480, 640, Full                     | The most height in px that the `⌘ P` list takes before it scrolls. Full stops at 80% of the window height                           |

---

## Terminal

These keys are in the `terminal` section. They act only while a terminal has focus, and they win over the `global` and `layout:compact` sections.

### Original

| Shortcut | Action                                |
| -------- | ------------------------------------- |
| `⌘ F`    | Find in screen and scrollback         |
| `⌘ A`    | Select all                            |
| `⌘ C`    | Copy                                  |
| `⌃ V`    | Paste image                           |
| `⌘ ←`    | Start of line (sends `C-a`)           |
| `⌘ →`    | End of line (sends `C-e`)             |
| `⌘ ⌫`    | Delete to start of line (sends `C-u`) |

In the find bar, `↩` and `⇧ ↩` go to the next and previous match, and `Esc` closes the bar.

### Modified

#### Without a mod

| Shortcut  | Default | Action                                                |
| --------- | ------- | ----------------------------------------------------- |
| `⌥ ⌫`     | `⌥ ⌫`   | Delete word backward: sends `M-DEL` in place of `C-w` |
| `⌘ X`     | unbound | Sends `M-x`                                           |
| `⇧ ⌘ ]`   | unbound | Sends `C-M-<right>` (default: next tab)               |
| `⇧ ⌘ [`   | unbound | Sends `C-M-<left>` (default: previous tab)            |
| `⌘ ↑`     | unbound | Sends `C-M-S-<up>`                                    |
| `⌘ ↓`     | unbound | Sends `C-M-S-<down>`                                  |
| `⌃ Tab`   | unbound | Sends `C-<tab>` (default: next tab)                   |
| `⇧ ⌃ Tab` | unbound | Sends `C-S-<tab>` (default: previous tab)             |

Herdr does not read `~/.config/ghostty/config`. The `send:` rows copy the text of the Ghostty keybinds, so Emacs gets the same keys in Herdr and in Ghostty. Edit a sequence in both files. The file removes the default `⌥ ←` and `⌥ →` lines (`M-b`, `M-f`): without them, Herdr sends the same text as Ghostty.

#### `paste-image` mod

| Shortcut | Default | Action                                         |
| -------- | ------- | ---------------------------------------------- |
| `⌘ V`    | `⌘ V`   | Paste; a clipboard image pastes as a file path |

---

## Custom actions

`tab.new` entries in the `global` section open a new tab that runs a command. They took the place of the cmux actions that this config had.

| Shortcut | Action                                                         |
| -------- | -------------------------------------------------------------- |
| `⇧ ⌘ Y`  | Claude Code, `claude --permission-mode auto`                   |
| `⌘ Y`    | Claude Code in the sandbox of Docker Sandboxes, `cbx claude .` |
| `⇧ ⌘ J`  | pi, `pi`                                                       |
| `⌘ J`    | pi in the sandbox, `cbx pi .`                                  |
| `⇧ ⌘ U`  | omp, `omp`                                                     |
| `⌘ U`    | omp in the sandbox, `cbx omp .`                                |
| `⌘ S`    | Shell in the sandbox, `cbx cd .`                               |
| `⌘ G`    | Magit in Doom Emacs, `doom -w magit cd`                        |
| `⌘ E`    | Doom Emacs, `doom`                                             |

Each command runs as `fish -C '<command>'`, because `cbx`, `doom`, `claude` and `pi` are fish functions. When the command stops, the tab stays open in fish.

---

## Machines

Recipes of `dot_config/herdr-app/justfile` that add a container to the Herdr machines (Settings > Machines) or remove it. Run them in the chezmoi source directory.

| Command                             | Action                                                                      |
| ----------------------------------- | --------------------------------------------------------------------------- |
| `just herdr-sandbox-add`            | Add the running coding-agent-sandbox devcontainer as the machine `sandbox`  |
| `just herdr-sandbox-rm`             | Remove the machine `sandbox`; its terminals keep running in the container   |
| `just herdr-sbx-add <name>`         | Add the Docker sandbox `<name>` (`sbx ls`) as a machine with the same name  |
| `just herdr-sbx-add <name> --cloud` | Add a cloud sandbox (`sbx --cloud ls`), marked temporary because it expires |
| `just herdr-sbx-rm <name>`          | Remove that machine; the sandbox and its terminals keep running             |

In the spaces list, each machine header has a + for a new space and a folder icon for a new folder. A program in the container cannot open a Herdr tab. To see a terminal that `hc run` started there, open a tab in a space on that machine and run `hc attach <name>`. `⌃ \` detaches, and the terminal stays live.

---

## Configuration file

Keys live in `~/.config/herdr-app/keys.json`, kept in chezmoi as `dot_config/herdr-app/keys.json`. Herdr reloads the file live. If the file is invalid, Herdr keeps the last good keys and writes the reason to `keys.error`. Check it with `herdr-app status`.

- Sections: `global`, `layout:<name>` (while that layout shows), `terminal` (a terminal has focus) and `mod:<name>`. The more specific section wins.
- Actions: a command (`tab.new`, `pane.split:right`), an object `{"command", "args"}`, `send:<text>` (types into the terminal), `<mod>.<command>` (goes to a mod) or `terminal` (the program gets the key).
- Herdr drops the key of a mod whose folder does not exist yet. The chezmoi script `herdr-keys` touches `keys.json` after an apply that adds or renames a mod, so Herdr reads the file again.
- The file is edited, so a Herdr upgrade does not add new default keys to it. Compare it with `defaults/keys.macos.json` of the new release and add them by hand.

`herdr-app commands` lists every command and its arguments.

---

## Unbound by default

Commands with no key in the defaults or in `keys.json`. Bind them in `keys.json`, or run them from the command palette or with `herdr-app do <command>`.

| Command               | Action                              |
| --------------------- | ----------------------------------- |
| `space.close`         | Close space                         |
| `space.move`          | Move space to an index              |
| `tab.settle`          | Put a tab away on this screen       |
| `tab-to-space.choose` | Move the shown tab to another space |
| `pane.rename`         | Rename pane                         |
| `pane.resize`         | Move the nearest pane border        |
| `terminal.scroll`     | Scroll the terminal history         |
| `window.maximize`     | Maximize window, or back            |
| `window.close`        | Close window                        |
| `app.show_all`        | Show all apps                       |
| `app.check_updates`   | Check for updates                   |
