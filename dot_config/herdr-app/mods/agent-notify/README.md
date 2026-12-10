# agent-notify

A Herdr mod that posts a macOS banner when an agent needs you while you work in another app, as cmux did. It has no keys and no commands.

| The agent turns | Banner title, for example |
| --------------- | ------------------------- |
| `blocked`       | Codex needs you           |
| `done`          | Claude Code finished      |

The banner text gives the space, the tab and the terminal title of the agent.

## Why it exists

Herdr posts its own toast when an agent needs you or finished while you were not looking, but only inside its window. Herdr does not show OSC 777 or OSC 9 notifications and has no macOS notification of its own, so the notifications that Claude and Pi send through the terminal get lost.

## How it works

One copy of the mod runs in a kept, invisible window (no frame, in the top-left corner), as [jump-attention](../jump-attention/README.md) does. Every 2 seconds, it compares the status of each agent in `agents()` with the last read. For each agent that turned `blocked` or `done`, it asks `lsappinfo` for the frontmost app. When that app is not Herdr (`dev.herdr.app`), it posts the banner with `osascript`. The agents that need you when the window starts get no banner.

## Start or check

```sh
herdr-app do mod.open --name agent-notify
herdr-app check ~/.config/herdr-app/mods/agent-notify
```

Run `mod.open` once after the first install. `herdr-app check` also runs a self-check of the banner rules. `herdr-app status` lists the window under `overlays` as `agent-notify`.

## Limits

- macOS shows the banners as Script Editor, because `osascript` posts them. The first banner can ask you to allow notifications for Script Editor. A click on a banner opens Script Editor, not the agent.
- Only an agent in a pane of a Herdr tab gets a banner. A terminal that `hc run` starts has no tab, so `agents()` does not list it.
- An agent status that changes and changes back within 2 seconds gets no banner.
- When the pane of the agent has focus in Herdr, Herdr may count the agent as seen and set `idle` in place of `done`. Then the end of that turn gets no banner.
