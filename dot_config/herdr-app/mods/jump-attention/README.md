# jump-attention

A Herdr mod, like cmux `jumpToUnread`, that also jumps to Emacs:

| Key | Command                | Focuses                                            |
| --- | ---------------------- | -------------------------------------------------- |
| ⌘I  | `jump-attention.next`  | the agent that needs you and changed most recently |
| ⌘⇧I | `jump-attention.prev`  | the agent that needs you and changed longest ago   |
| ⌥⌘E | `jump-attention.emacs` | the first Doom Emacs pane of the shown space       |

The palette lists them as Jump to agent that needs you, Jump to agent that has waited longest and Jump to Emacs. An agent needs you when its status is `blocked` (it waits for an answer) or `done` (it finished while you were not looking). When no other agent needs you, the key does nothing.

Press ⌘I again to go to the next one, from the most recent change to the oldest, wrapping. ⌘⇧I goes the other way, so it also takes you back one step after you press ⌘I too often. A `done` agent turns `idle` when you look at it, so it leaves the list. A `blocked` agent stays in the list until you answer it.

⌘I and ⌘⇧I go to the agents of every sidebar tab of [compact-spaces](../compact-spaces/README.md#sidebar-tabs), and the tab of that agent then shows. To keep both keys in the shown sidebar tab, turn off Needs-you keys reach all tabs in Settings > Look, in the card of the `compact` layout (the `needs_you_all_tabs` option of `../../layouts/compact.json`). A tab that does not show has a dot when an agent in it needs you.

## Jump to Emacs

⌥⌘E focuses the first pane of the shown space whose title ends in `Doom Emacs`, Magit frames included: in tab order, then in pane order. A Doom frame sets that title for every buffer it shows, with ` [<daemon>]` after it for a named daemon. When no pane of the shown space matches, nothing happens. Under cmux, `cmux-jump` and a Karabiner rule did this on the same key.

## Why it exists

Herdr has no command for cmux `jumpToUnread`. `agent.next` and `agent.prev` (⌘] and ⌘[) step through every agent, also the ones that still work, so you must look at each agent to find the one that waits for you.

## How it works

One copy of the mod runs in a kept, invisible window (no frame, in the top-left corner), as [focus-last](../focus-last/README.md) does. The command in `keys.json` reaches that copy through `nextCommand()`. For `next` and `prev`, it sorts the `blocked` and `done` agents of `agents()` by `seq` (higher is more recent), takes the one after the agent in the focused pane (`next`) or before it (`prev`), and runs `agent.focus` with its address. For `emacs`, it reads `spaces()` and `panes()` and runs `pane.focus`.

`tabs.js.tmpl` makes chezmoi copy `../compact-spaces/tabs.js` here, for the sidebar tab of each space while the switch is off.

## Start or check

```sh
herdr-app do mod.open --name jump-attention
herdr-app check ~/.config/herdr-app/mods/jump-attention
```

Run `mod.open` once after the first install, or when ⌘I does nothing in the layout where the window runs. `herdr-app check` also runs a self-check of the pick rules and of the Emacs title rule. `herdr-app status` lists the window under `overlays` as `jump-attention`.
