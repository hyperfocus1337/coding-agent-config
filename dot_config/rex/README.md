# Rex setup

chezmoi manages `init.lua` (`dot_config/rex/` in the chezmoi source, `~/.config/rex/` on disk). It copies the keys of the Herdr setup in `dot_config/herdr-app/README.md` of the coding-agent-config repository to Rex. In Rex, a Herdr space is a session and a Herdr tab is a tab.

Rex does not watch the file, and `rex` is not on the PATH: it is in `/Applications/Rex.app/Contents/Helpers/Rex Server.rex/Contents/MacOS/`. The commands for an edit:

1. `rex config check <file>` validates a file before you apply it. A misspelled action name is not an error here, because the client supplies the actions.
2. After `chezmoi apply`, `rex config reload` loads the file.
3. `rex keymap` lists what the server loaded.

`rex -C <client> actions` lists the actions of a connected app. The [Mac Actions reference](https://www.superlogical.com/rex/docs/reference/mac-actions) lists them too.

## Keys

| Keys                          | Action                                                                |
| ----------------------------- | --------------------------------------------------------------------- |
| ⇧← ⇧→                         | `client.tab.previous`, `client.tab.next`                              |
| ⌘⇧, ⌘⇧.                       | `client.tab.move.backward`, `client.tab.move.forward`                 |
| F2, ⌘⇧W                       | `client.tab.rename`, `client.tab.close`                               |
| ⌘⇧C                           | copy the name of the shown tab (`copy_tab_name`)                      |
| ⇧↑ ⇧↓ ⌥⌘[ ⌥⌘]                 | `session.previous`, `session.next`                                    |
| ⌃⇧↑ ⌃⇧↓                       | move the session one place up or down in the sidebar (`session_move`) |
| ⌥⌘1…9                         | go to session N in the sidebar order (`session_goto`)                 |
| ⇧F2                           | `session.rename`                                                      |
| ⌘B                            | `client.sidebar.toggle`                                               |
| ⌥\` ⌘⌥\`                      | `client.navigate.back`                                                |
| ⌘Y ⌘⇧Y ⌘J ⌘⇧J ⌘U ⌘⇧U ⌘S ⌘G ⌘E | a new tab with the same commands as in Herdr (`tab_run`)              |
| ⌘A                            | `pane.select_all`                                                     |

Rex has one pane history across tabs and sessions, so ⌥\` and ⌘⌥\` both go back in it. In Herdr, ⌥\` went to the previous space and ⌘⌥\` to the previous tab.

`tab_run` opens the tab in the folder of the focused pane and types the command into fish, because `cbx`, `doom`, `claude` and `pi` are fish functions. The tab stays open in fish after the command stops, as with `fish -C` in Herdr. Unlike `fish -C`, the command goes into the fish history.

### Keys from the Rex defaults

The file does not bind these keys, so Rex uses its defaults. The Herdr column gives the action in `dot_config/herdr-app/keys.json` of the coding-agent-config repository.

| Keys                | Rex                                           | Herdr                                           |
| ------------------- | --------------------------------------------- | ----------------------------------------------- |
| ⌘T                  | `client.tab.new`                              | `tab.new`                                       |
| ⌘W                  | `client.close`                                | `pane.close`                                    |
| ⌘N                  | `session.new`                                 | `space.new`                                     |
| ⌘D ⌘⇧D              | `pane.split.right`, `pane.split.down`         | `pane.split:right`, `pane.split:down`           |
| ⌘⇧Enter             | `pane.zoom`                                   | `pane.zoom`                                     |
| ⌥⌘← ⌥⌘→ ⌥⌘↑ ⌥⌘↓     | `pane.focus.left`, `.right`, `.up`, `.down`   | `pane.go:left`, `:right`, `:up`, `:down`        |
| ⌥⇧⌘← ⌥⇧⌘→ ⌥⇧⌘↑ ⌥⇧⌘↓ | `pane.move.left`, `.right`, `.up`, `.down`    | `pane.swap:left`, `:right`, `:up`, `:down`      |
| ⌘1…9                | `client.tab.goto`                             | `tab.select:N`                                  |
| ⌘P                  | `pane.go_to`                                  | `mod.open:picker-extras`                        |
| ⌘⇧P                 | `client.palette.toggle`                       | `app.palette`                                   |
| ⌘⇧T                 | `session.undo_close`                          | `reopen-tab.reopen`                             |
| ⌘F                  | `client.find.open`                            | `terminal.search`                               |
| ⌘= ⌘- ⌘0            | `client.font.increase`, `.decrease`, `.reset` | `app.zoom_in`, `app.zoom_out`, `app.zoom_reset` |

Three of these keys do not act as in Herdr:

- ⌘⇧T opens the last closed pane again. In Herdr, `reopen-tab` opens the last closed tab again, with its folder and command.
- ⌥⇧⌘ and an arrow moves the pane. In Herdr, it swaps the pane with the pane next to it.
- ⌘= ⌘- ⌘0 change the font size. In Herdr, they zoom the whole app.

## Terminal keys

The `send_text` action types the text of the keybinds in [../ghostty/config](../ghostty/config) into the focused pane, so terminal Doom reads the same keys as in Ghostty and Herdr. Edit a sequence in both files.

| Keys       | Sends                     |
| ---------- | ------------------------- |
| ⌘X         | M-x                       |
| ⌘← ⌘→ ⌘⌫   | C-a, C-e, C-u             |
| ⌥← ⌥→      | M-left, M-right           |
| ⌥⌫         | ESC DEL (M-DEL)           |
| ⌘⇧[ ⌘⇧]    | C-M-left, C-M-right       |
| ⌘↑ ⌘↓      | C-M-S-up, C-M-S-down      |
| ⌃Tab ⌃⇧Tab | `C-<tab>`, `C-S-<tab>`    |
| ⌘K         | s-k, for the Doom sidebar |

## What the rebindings cost

The Rex defaults are in the [Mac Actions reference](https://www.superlogical.com/rex/docs/reference/mac-actions) for Rex 0.1.0-preview.25. The actions in this table lose their key, but they are still in the command palette (⌘⇧P). To give a key back to Rex, delete its `rex.bind` line in `init.lua`.

| Keys       | Rex default                              | What it did                                 | Now                                | Replacement               |
| ---------- | ---------------------------------------- | ------------------------------------------- | ---------------------------------- | ------------------------- |
| ⌘K         | `session.switch`                         | Opened the session switcher                 | Sends s-k to Doom, as Ghostty does | ⌘P (Go to Anything)       |
| ⌘⇧C        | `pane.copy_mode.enter`                   | Selected scrollback text with the keyboard  | `copy_tab_name`                    | none                      |
| ⌘↑ ⌘↓      | `client.prompt.previous`, `.next`        | Jumped to the previous or next shell prompt | Sends C-M-S-up and C-M-S-down      | none                      |
| ⌘G         | `client.find.next`                       | Went to the next find match                 | `tab_run` with `doom -w magit cd`  | none                      |
| ⌘Y         | `client.quick_look`                      | Opened Quick Look                           | `tab_run` with `cbx claude .`      | none                      |
| ⌘⇧[ ⌘⇧]    | `client.tab.previous`, `client.tab.next` | Went to the previous or next tab            | Sends C-M-left and C-M-right       | ⇧← ⇧→                     |
| ⌃Tab ⌃⇧Tab | `client.tab.next`, `client.tab.previous` | Went to the next or previous tab            | Sends `C-<tab>` and `C-S-<tab>`    | ⇧→ ⇧←                     |
| ⌥⌘[ ⌥⌘]    | `client.navigate.back`, `.forward`       | Went back or forward in the pane history    | `session.previous`, `session.next` | ⌥\` for back; no forward  |
| ⌃⇧↑ ⌃⇧↓    | `client.tab.move.backward`, `.forward`   | Moved the tab one place                     | `session_move`                     | ⌘⇧, ⌘⇧.                   |
| ⌘⇧U        | `client.update.accept`                   | Installed a downloaded update               | `tab_run` with `omp`               | ⌥⇧⌘U (Relaunch when Idle) |
| ⌘⇧,        | `client.diagnostics`                     | Opened Rex Diagnostics                      | `client.tab.move.backward`         | none                      |
| ⌘⇧.        | `client.notice.dismiss`                  | Closed a notice banner                      | `client.tab.move.forward`          | none                      |

These keys keep their function with the Ghostty bytes in place of the Rex `pane.send_key` default: ⌘← ⌘→ ⌘⌫ ⌥← ⌥→.

This config also takes keys from the program in the terminal. The Rex defaults leave these keys to the program:

| Keys        | Action here                     | What the program loses                           |
| ----------- | ------------------------------- | ------------------------------------------------ |
| ⇧← ⇧→ ⇧↑ ⇧↓ | previous or next tab or session | Shift+arrow, for example shift-select in Emacs   |
| ⌥\`         | `client.navigate.back`          | the dead key for a grave accent (à) on US layout |
| F2 ⇧F2      | rename the tab or the session   | F2 and S-F2                                      |

## Not ported

Rex has no action for these Herdr keys:

- ⌘I ⌘⇧I (`jump-attention`): the Rex activity sidebar on ⌘. shows the agents that need you.
- ⌘[ ⌘] (`agent.prev`, `agent.next`): the Rex default, `pane.focus_previous` and `pane.focus_next`, stays.
- ⌘⇧L (`layout.switch`).
- ⌘V for a clipboard image (`paste-image`): Rex pastes with its own handler.
