# jump-attention

A Herdr mod, like cmux `jumpToUnread`:

| Key | Command               | Focuses                                            |
| --- | --------------------- | -------------------------------------------------- |
| ⌘⇧I | `jump-attention.next` | the agent that needs you and changed most recently |

The palette lists it as Jump to Agent That Needs You. An agent needs you when its status is `blocked` (it waits for an answer) or `done` (it finished while you were not looking). When no other agent needs you, the key does nothing.

Press ⌘⇧I again to go to the next one, from the most recent change to the oldest, wrapping. A `done` agent turns `idle` when you look at it, so it leaves the list. A `blocked` agent stays in the list until you answer it.

## Why it exists

Herdr has no command for cmux `jumpToUnread`. `agent.next` and `agent.prev` (⌘] and ⌘[) step through every agent, also the ones that still work, so you must look at each agent to find the one that waits for you.

## How it works

One copy of the mod runs in a kept, invisible window (no frame, in the top-left corner), as [focus-last](../focus-last/README.md) does. The command in `keys.json` reaches that copy through `nextCommand()`. It sorts the `blocked` and `done` agents of `agents()` by `seq` (higher is more recent), takes the one after the focused agent, and runs `agent.focus` with its address.

## Start or check

```sh
herdr-app do mod.open --name jump-attention
herdr-app check ~/.config/herdr-app/mods/jump-attention
```

Run `mod.open` once after the first install, or when ⌘⇧I does nothing in the layout where the window runs. `herdr-app check` also runs a self-check of the pick rules. `herdr-app status` lists the window under `overlays` as `jump-attention`.
