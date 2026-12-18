# focus-last

A Herdr mod, like cmux Focus Last:

| Key       | Command            | Goes back to                                                              |
| --------- | ------------------ | ------------------------------------------------------------------------- |
| `` ⌥` ``  | `focus-last.back`  | the space you were in before this one, in the same sidebar tab            |
| `` ⌘` ``  | `focus-last.tab`   | the tab you were in before this one, in the same space                    |
| `` ⌥⌘` `` | `focus-last.agent` | the agent session that had focus before this one, in the same sidebar tab |

Two presses switch back and forth. macOS has "Move focus to next window" on `` ⌘` ``, but Herdr gets the key first. The palette lists them as Focus last, Focus last tab and Focus last agent.

Each key stays at its own level. `` ⌘` `` stays in the shown space, and `` ⌥` `` and `` ⌥⌘` `` stay in the shown sidebar tab of [compact-spaces](../compact-spaces/README.md#sidebar-tabs). When the history has no other tab of that space, or no other space or agent session of that sidebar tab, the key does nothing. To go one level up, press the next key: `` ⌥` `` shows the tab that was last in front in the space, and `` ⌥⇧` `` shows the space that was last in front in the sidebar tab.

With the sidebar tabs off, and in a layout without them, `` ⌥` `` goes to every space and `` ⌥⌘` `` to every agent session. `` ⌥⌘` `` also goes to every agent session while Last agent key reaches all tabs is on in Settings > Look, in the card of the `compact` layout (the `last_agent_all_tabs` option of `../../layouts/compact.json`).

From a pane with no agent, such as Emacs or fish, `` ⌥⌘` `` goes to the agent session that you left last in the shown sidebar tab, also in another space of it. An agent session that ended is skipped.

## Why it exists

Herdr has no focus history and no command to go back to the last space or tab. cmux does this with `focusHistoryLast` (History > Focus Last) on `` ⌥` ``, and this mod gives Herdr the same key.

## How it works

One copy of the mod runs in a kept, invisible window (no frame, in the top-left corner). Herdr renders it on each space or tab switch, and each render records the space, the tab and the agent that you left. It keeps the last 20 spaces, the last 20 tabs and the last 20 agents in memory. The agent is the one of `agents()` in the focused pane, not `focused().agent`, which keeps the last agent while a pane with no agent has focus.

The three commands in `keys.json` reach that copy through `nextCommand()`. Each reads the focus again before it moves. `focus-last.tab` takes the last tab in the history that is in the shown space, and `focus-last.back` takes the last space that is in the shown sidebar tab. `focus-last.agent` takes the last agent whose space is in the shown sidebar tab, and runs `agent.focus` with its address, which also shows its space and tab.

The 20 tabs are of all spaces, and the 20 spaces and the 20 agents are of all sidebar tabs, so 20 switches elsewhere push out the ones of this space or sidebar tab. `tabs.js.tmpl` makes chezmoi copy `../compact-spaces/tabs.js` here, for the sidebar tab of each space.

A copy that `mod.open` starts only opens the window and closes itself. Herdr reopens a kept window at each start. A layout switch closes the window, and Herdr opens it again when that layout shows again, so the keys do nothing in another layout. The history starts empty after a restart, after a layout switch, and after each `mod.open`, because the new window replaces the open one.

## Start or check

```sh
herdr-app do mod.open --name focus-last
herdr-app check ~/.config/herdr-app/mods/focus-last
```

Run `mod.open` once after the first install, or when the keys do nothing in the layout where the window runs. `herdr-app check` also runs a self-check of the history rules. `herdr-app status` lists the window under `overlays` as `focus-last`.
