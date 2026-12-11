# focus-last

A Herdr mod, like cmux Focus Last:

| Key                 | Command           | Goes back to                                               |
| ------------------- | ----------------- | ---------------------------------------------------------- |
| `` ⌥` ``            | `focus-last.back` | the space you were in before this one                      |
| `` ⌘⌥` ``, `` ⌘` `` | `focus-last.tab`  | the tab you were in before this one, also in another space |

Two presses switch back and forth. macOS has "Move focus to next window" on `` ⌘` ``, but Herdr gets the key first. The palette lists them as Focus Last and Focus Last Tab.

## Why it exists

Herdr has no focus history and no command to go back to the last space or tab. cmux does this with `focusHistoryLast` (History > Focus Last) on `` ⌥` ``, and this mod gives Herdr the same key.

## How it works

One copy of the mod runs in a kept, invisible window (no frame, in the top-left corner). Herdr renders it on each space or tab switch, and each render records the space and tab that you left. It keeps the last 20 spaces and the last 20 tabs in memory.

The two commands in `keys.json` reach that copy through `nextCommand()`. `back` reads the focus again before it moves.

A copy that `mod.open` starts only opens the window and closes itself. Herdr reopens a kept window at each start. A layout switch closes the window, and Herdr opens it again when that layout shows again, so the keys do nothing in another layout. The history starts empty after a restart, after a layout switch, and after each `mod.open`, because the new window replaces the open one.

## Start or check

```sh
herdr-app do mod.open --name focus-last
herdr-app check ~/.config/herdr-app/mods/focus-last
```

Run `mod.open` once after the first install, or when `` ⌥` `` does nothing in the layout where the window runs. `herdr-app check` also runs a self-check of the history rules. `herdr-app status` lists the window under `overlays` as `focus-last`.
