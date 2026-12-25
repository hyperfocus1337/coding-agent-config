# Rex setup

chezmoi manages `init.lua` (`dot_config/rex/` in this repository, `~/.config/rex/` on disk). It copies the keys of the [Herdr setup](../herdr-app/README.md) to Rex, where Rex has an action for them. In Rex, a Herdr space is a session and a Herdr tab is a tab.

Rex does not watch the file, and `rex` is not on the PATH: it is in `/Applications/Rex.app/Contents/Helpers/Rex Server.rex/Contents/MacOS/`. The commands for an edit:

1. `rex config check <file>` validates a file before you apply it. A misspelled action name is not an error here, because the client supplies the actions.
2. After `just chezmoi`, `rex config reload` loads the file.
3. `rex keymap` lists what the server loaded.

`rex -C <client> actions` lists the actions of a connected app. The [Mac Actions reference](https://www.superlogical.com/rex/docs/reference/mac-actions) lists them too.

## Keys

| Keys                          | Action                                                               |
| ----------------------------- | -------------------------------------------------------------------- |
| ⇧← ⇧→ ⇧↑ ⇧↓                   | `client.tab.previous`, `client.tab.next`                             |
| ⌘⇧, ⌘⇧.                       | `client.tab.move.backward`, `client.tab.move.forward`                |
| ⌘9                            | `client.tab.goto` with index -1, the last tab                        |
| F2, ⌘⇧W                       | `client.tab.rename`, `client.tab.close`                              |
| ⇧F2                           | `session.rename`                                                     |
| ⌘B                            | `client.sidebar.toggle`                                              |
| ⌥\`                           | `client.navigate.back`                                               |
| ⌥⌘T                           | `pane.move_to_new_tab`                                               |
| ⌥⇧⌘T                          | `pane.move_to_tab`, which asks for the tab                           |
| ⌘I                            | `pane.view_activity`, a list of the active programs, agents included |
| ⌘Y ⌘⇧Y ⌘J ⌘⇧J ⌘U ⌘⇧U ⌘S ⌘G ⌘E | a new tab with the same commands as in Herdr (`tab_run`)             |
| ⌘A                            | `pane.select_all`                                                    |

⇧↑ ⇧↓ go to the previous or next tab, because the Rex tabs are in a vertical list. In Herdr, they go to the previous or next space. `session.previous` and `session.next` have no key: use ⌘P.

Rex has one pane history across tabs and sessions, so ⌥\` goes back in it, and each press goes one pane further back. In Herdr, ⌥\` goes to the previous space, and a second press returns. ⌥⌘[ and ⌥⌘] are the Rex defaults for back and forward.

`tab_run` opens the tab in the folder of the focused pane and types the command into fish, because `cbx`, `doom`, `claude` and `pi` are fish functions. The tab stays open in fish after the command stops, as with `fish -C` in Herdr. Unlike `fish -C`, the command goes into the fish history.

### Keys from the Rex defaults

The file does not bind these keys, so Rex uses its defaults. The Herdr column gives the action in [`keys.json`](../herdr-app/keys.json).

| Keys                | Rex                                           | Herdr                                           |
| ------------------- | --------------------------------------------- | ----------------------------------------------- |
| ⌘T                  | `client.tab.new`                              | `tab.new`                                       |
| ⌘W                  | `client.close`                                | `pane.close`                                    |
| ⌘N                  | `session.new`                                 | `space.new`                                     |
| ⌘D ⌘⇧D              | `pane.split.right`, `pane.split.down`         | `pane.split:right`, `pane.split:down`           |
| ⌘⇧Enter             | `pane.zoom`                                   | `pane.zoom`                                     |
| ⌥⌘← ⌥⌘→ ⌥⌘↑ ⌥⌘↓     | `pane.focus.left`, `.right`, `.up`, `.down`   | `pane.go:left`, `:right`, `:up`, `:down`        |
| ⌥⇧⌘← ⌥⇧⌘→ ⌥⇧⌘↑ ⌥⇧⌘↓ | `pane.move.left`, `.right`, `.up`, `.down`    | `pane.swap:left`, `:right`, `:up`, `:down`      |
| ⌘1…8                | `client.tab.goto`                             | `compact-tabs.tab-N`                            |
| ⌃⇧↑ ⌃⇧↓             | `client.tab.move.backward`, `.forward`        | `compact-spaces.up`, `compact-spaces.down`      |
| ⌘P                  | `pane.go_to`                                  | `mod.open:picker-extras`                        |
| ⌘⇧P                 | `client.palette.toggle`                       | `app.palette`                                   |
| ⌘⇧T                 | `session.undo_close`                          | `reopen-tab.reopen`                             |
| ⌘F                  | `client.find.open`                            | `terminal.search`                               |
| ⌘= ⌘- ⌘0            | `client.font.increase`, `.decrease`, `.reset` | `app.zoom_in`, `app.zoom_out`, `app.zoom_reset` |

Four of these keys do not act as in Herdr:

- ⌘⇧T opens the last closed pane again. In Herdr, `reopen-tab` opens the last closed tab again, with its folder and command.
- ⌥⇧⌘ and an arrow moves the pane. In Herdr, it swaps the pane with the pane next to it.
- ⌃⇧↑ ⌃⇧↓ move the tab, because the Rex tabs are in a vertical list. In Herdr, they move the space.
- ⌘= ⌘- ⌘0 change the font size. In Herdr, they zoom the whole app.

## Terminal keys

The `send_text` action types the text of the keybinds in `~/.config/ghostty/config` (kept in the personal chezmoi repository) into the focused pane, so terminal Doom reads the same keys as in Ghostty and Herdr. Edit a sequence in both files.

| Keys       | Sends                     |
| ---------- | ------------------------- |
| ⌘X         | M-x                       |
| ⌥← ⌥→      | M-left, M-right           |
| ⌥⌫         | ESC DEL (M-DEL)           |
| ⌘⇧[ ⌘⇧]    | C-M-left, C-M-right       |
| ⌘↑ ⌘↓      | C-M-S-up, C-M-S-down      |
| ⌃Tab ⌃⇧Tab | `C-<tab>`, `C-S-<tab>`    |
| ⌘K         | s-k, for the Doom sidebar |

⌘← ⌘→ ⌘⌫ have no line, because the Rex defaults send C-a, C-e and C-u for them.

## What the rebindings cost

The Rex defaults are in the [Mac Actions reference](https://www.superlogical.com/rex/docs/reference/mac-actions) for Rex 1.0.1. The actions in this table lose their key, but they are still in the command palette (⌘⇧P). To give a key back to Rex, delete its `rex.bind` line in `init.lua`.

| Keys       | Rex default                              | What it did                                 | Now                                           | Replacement               |
| ---------- | ---------------------------------------- | ------------------------------------------- | --------------------------------------------- | ------------------------- |
| ⌘K         | `session.switch`                         | Opened the session switcher                 | Sends s-k to Doom, as Ghostty does            | ⌘P (Go to Anything)       |
| ⌘↑ ⌘↓      | `client.prompt.previous`, `.next`        | Jumped to the previous or next shell prompt | Sends C-M-S-up and C-M-S-down                 | none                      |
| ⌘G         | `client.find.next`                       | Went to the next find match                 | `tab_run` with `doom -w magit cd`             | none                      |
| ⌘Y         | `client.quick_look`                      | Opened Quick Look                           | `tab_run` with `cbx claude .`                 | none                      |
| ⌘⇧[ ⌘⇧]    | `client.tab.previous`, `client.tab.next` | Went to the previous or next tab            | Sends C-M-left and C-M-right                  | ⇧← ⇧→                     |
| ⌃Tab ⌃⇧Tab | `client.tab.next`, `client.tab.previous` | Went to the next or previous tab            | Sends `C-<tab>` and `C-S-<tab>`               | ⇧→ ⇧←                     |
| ⌘9         | `client.tab.goto`                        | Went to a tab by number                     | `client.tab.goto` with index -1, the last tab | none                      |
| ⌘⇧W        | `client.window.close`                    | Closed the window                           | `client.tab.close`                            | none                      |
| ⌥⌘T        | `client.toolbar.reveal`                  | Showed a hidden toolbar                     | `pane.move_to_new_tab`                        | none                      |
| ⌥⇧⌘T       | `client.pane_header.reveal`              | Showed a hidden pane header                 | `pane.move_to_tab`                            | none                      |
| ⌘⇧U        | `client.update.accept`                   | Installed a downloaded update               | `tab_run` with `omp`                          | ⌥⇧⌘U (Relaunch when Idle) |
| ⌘⇧,        | `client.diagnostics`                     | Opened Rex Diagnostics                      | `client.tab.move.backward`                    | none                      |
| ⌘⇧.        | `client.notice.dismiss`                  | Closed a notice banner                      | `client.tab.move.forward`                     | none                      |

⌥← and ⌥→ send the Ghostty bytes in place of the Rex `pane.send_key` default.

This config also takes keys from the program in the terminal. The Rex defaults leave these keys to the program:

| Keys        | Action here                   | What the program loses                           |
| ----------- | ----------------------------- | ------------------------------------------------ |
| ⇧← ⇧→ ⇧↑ ⇧↓ | previous or next tab          | Shift+arrow, for example shift-select in Emacs   |
| ⌥\`         | `client.navigate.back`        | the dead key for a grave accent (à) on US layout |
| F2 ⇧F2      | rename the tab or the session | F2 and S-F2                                      |

## Not ported

These Herdr keys have no line in `init.lua`, because Rex has no equal for them or a default that fits better:

- ⌘⇧I (`jump-attention.prev`) and ⌥⌘E (`jump-attention.emacs`): Rex has no action for them. The Rex activity sidebar on ⌘. also shows the agents that need you.
- ⌘\\ ⌥⌘1…9 ⌥⇧↑ ⌥⇧↓ (agent by number, last, first, previous and next): Rex has no agents list.
- ⌘[ ⌘] ⌥⌘[ ⌥⌘] (previous and next agent): the Rex defaults for the pane focus and the pane history stay.
- ⌥⌘\` (`focus-last.agent`): the Rex pane history does not separate agents from other panes.
- ⌥⇧1…9 ⌥⇧[ ⌥⇧] ⌥⇧← ⌥⇧→ ⌥⇧\` ⌃⇧← ⌃⇧→ (sidebar tabs of `compact-spaces`): Rex has no sidebar tabs.
- ⌘O ⌘⇧O (spaces with uncommitted changes, `compact-spaces`): Rex does not show git changes.
- ⌥1…9 (space by number, and the last space): ⌘1…9 selects the tab, and ⌘P finds a session.
- ⌘⇧C (`compact-tabs.copy-name`): the Rex default, `pane.copy_mode.enter`, stays. It selects scrollback text with the keyboard.
- ⌘\` (`focus-last.tab`): ⌥\` already goes back in the one pane history.
- ⌘⇧L (`layout.switch`): Rex has no layouts to switch.
- ⌘V for a clipboard image (`paste-image`): Rex pastes with its own handler.
