# reopen-tab

A Herdr mod, like Reopen Closed Tab in a browser:

| Key | Command             | Opens again                  |
| --- | ------------------- | ---------------------------- |
| ⌘⇧T | `reopen-tab.reopen` | the tab that you closed last |

Each press opens the next older closed tab, up to 20. The palette lists the command as Reopen Closed Tab.

## How it works

Herdr has no command to reopen a closed tab, and a closed tab ends its terminals. One copy of the mod runs in a kept, invisible window (no frame, in the top-left corner), as [focus-last](../focus-last/README.md) does. Herdr renders it on each change to the spaces, panes or terminals, and each render records, for each tab, its space, its position, its name (only if you named it), and the live folder and the start command (`argv`) of its first pane.

`reopen` runs `tab.new` with that folder, command and name, in the old space at the old position. If the space is closed, the tab opens in the shown space. The tab gets a new terminal: the scrollback and the program state do not come back, and a tab with a split gets only its first pane. A tab that only a machine going offline hid is not recorded as closed.

The closed tabs live in memory. They are lost after a restart, after a layout switch, and after each `mod.open`.

## Start or check

```sh
herdr-app do mod.open --name reopen-tab
herdr-app check ~/.config/herdr-app/mods/reopen-tab
```

Run `mod.open` once after the first install, or when ⌘⇧T does nothing in the layout where the window runs. `herdr-app check` also runs a self-check of the closed-tab rules. `herdr-app status` lists the window under `overlays` as `reopen-tab`.
