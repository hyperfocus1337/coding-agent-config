# focus-last

A Herdr mod, like cmux Focus Last:

| Key       | Command            | Goes back to                                                            |
| --------- | ------------------ | ----------------------------------------------------------------------- |
| `` ⌥` ``  | `focus-last.back`  | the space you were in before this one                                   |
| `` ⌘` ``  | `focus-last.tab`   | the tab you were in before this one, in the same space                  |
| `` ⌥⇧` `` | `focus-last.agent` | the agent session that had focus before this one, also in another space |

Two presses switch back and forth. macOS has "Move focus to next window" on `` ⌘` ``, but Herdr gets the key first. The palette lists them as Focus last, Focus last tab and Focus last agent.

`` ⌘` `` stays in the shown space. When the history has no other tab of that space, the key does nothing. To go back to a tab of another space, press `` ⌥` `` for the space: Herdr shows the tab that was last in front there.

From a pane with no agent, such as Emacs or fish, `` ⌥⇧` `` goes to the agent session that you left last. An agent session that ended is skipped. `` ⌥⇧` `` works because the Karabiner rule `bypass_mac_shift_option_bug.json` is off. While that rule is on, bind `` ctrl-shift-cmd-` `` instead.

## Why it exists

Herdr has no focus history and no command to go back to the last space or tab. cmux does this with `focusHistoryLast` (History > Focus Last) on `` ⌥` ``, and this mod gives Herdr the same key.

## How it works

One copy of the mod runs in a kept, invisible window (no frame, in the top-left corner). Herdr renders it on each space or tab switch, and each render records the space, the tab and the agent that you left. It keeps the last 20 spaces, the last 20 tabs and the last 20 agents in memory. The agent is the one of `agents()` in the focused pane, not `focused().agent`, which keeps the last agent while a pane with no agent has focus.

The three commands in `keys.json` reach that copy through `nextCommand()`. Each reads the focus again before it moves. `focus-last.tab` takes the last tab in the history that is in the shown space. The 20 tabs are of all spaces, so 20 tab switches in other spaces push out the tabs of this one. `focus-last.agent` runs `agent.focus` with the address of the agent, which also shows its space and tab.

A copy that `mod.open` starts only opens the window and closes itself. Herdr reopens a kept window at each start. A layout switch closes the window, and Herdr opens it again when that layout shows again, so the keys do nothing in another layout. The history starts empty after a restart, after a layout switch, and after each `mod.open`, because the new window replaces the open one.

## Start or check

```sh
herdr-app do mod.open --name focus-last
herdr-app check ~/.config/herdr-app/mods/focus-last
```

Run `mod.open` once after the first install, or when the keys do nothing in the layout where the window runs. `herdr-app check` also runs a self-check of the history rules. `herdr-app status` lists the window under `overlays` as `focus-last`.
