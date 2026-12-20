# compact-toast

A clone of the shipped `toast` mod, the mod that shows the notifications of Herdr. It adds one thing: a notification that comes while another app is in front also goes to macOS as a banner. `../../layouts/compact.json` names the mod as its `toast`, so the mod has no block, no keys and no commands.

| Herdr is           | You get                                                              |
| ------------------ | -------------------------------------------------------------------- |
| in front           | the toast inside the window, as in the shipped mod                   |
| behind another app | the toast, and a macOS banner with the title and the first body line |

Herdr writes the text of an agent notification itself: a title such as "Claude Code finished" or "Codex needs you", and the space and the tab as the body ("acme / 1").

## Why it exists

Herdr shows a toast only inside its window and has no macOS notification of its own. It also does not show the OSC 777 and OSC 9 notifications that Claude and Pi send through the terminal. So with another app in front, only the sound of Herdr tells you that an agent needs you.

## How it works

Herdr opens one copy of the toast mod for each notification: its own notifications for agents, and each `notify()` of a mod. It does this also while another app is in front (tested on 2026-12-20 with Herdr 0.1.21). `init` gives the props of the toast to `banner.js`, which asks `lsappinfo` for the frontmost app. When that app is not Herdr (`dev.herdr.app`), it posts the banner with `osascript`. The toast in the window does not change.

| File            | Contents                                                    |
| --------------- | ----------------------------------------------------------- |
| `main.js`       | the shipped `toast` code, with `init` as the only addition  |
| `banner.js`     | the frontmost-app check, the banner and the self-check      |
| `.oxfmtrc.json` | keeps the formatter off `main.js`, so it stays a plain diff |

## macOS settings

macOS shows the banners as Script Editor, because `osascript` posts them. Set these in System Settings > Notifications > Script Editor:

- Allow notifications: on. The first banner can ask for this.
- Notification Center: off. With it on, each banner stays in Notification Center until you remove it.
- Alert style: Temporary, so a banner goes away by itself.

## Check and upgrade

```sh
herdr-app check ~/.config/herdr-app/mods/compact-toast
```

The check also runs the self-check of the banner text. Herdr does not update a clone. After a Herdr upgrade:

1. Compare `cloned_from.version` in `mod.json` with the version of Herdr.
2. Run `diff ~/.config/herdr-app/mods/toast/main.js ~/.config/herdr-app/mods/compact-toast/main.js`. The only differences must be the lines with a `compact-toast` comment and `render(_cx)`.
3. Copy the changes of the shipped file, set the new version in `mod.json`, and run the check.

## Limits

- A click on a banner opens Script Editor, not the agent. The toast props hold the action for the click (`agent.focus` with the terminal of the agent), which `osascript` cannot use.
- Each notification gets a banner while another app is in front, also one that is not about an agent, such as the error of a tab command.
- A layout shows the banners only when it names this mod as its `toast`. Another layout shows the shipped toast.
- A hidden or minimized Herdr window is not tested.
