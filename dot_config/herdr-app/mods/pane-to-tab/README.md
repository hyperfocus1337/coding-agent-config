# pane-to-tab

A Herdr mod that turns a pane of a split tab into a tab, and a tab into a pane of another tab:

| Key  | Command            | Moves                                             |
| ---- | ------------------ | ------------------------------------------------- |
| ⌥⌘T  | `pane-to-tab.move` | the focused pane to a tab of its own              |
| ⌥⇧⌘T | `pane-to-tab.join` | the pane of a one-pane tab into the tab beside it |

The palette lists the command as Move pane to new tab. In the `compact` layout, the right-click menu of a terminal has the same command as Move to new tab ([compact-menu](../compact-menu/README.md)). The new tab comes directly after the tab of the split, and it gets focus. The terminal stays the same, so the program runs on and its scrollback goes with it. A name that you gave the pane becomes the name of the tab.

⌥⌘T does nothing when the focused pane is the only pane of its tab, or when it shows a mod and no terminal.

## The reverse move

⌥⇧⌘T takes the pane of the shown tab into the tab on its left, on the right of the pane that has the focus there. The first tab of a space goes into the tab on its right. The palette lists the command as Move tab into the tab beside it. The shown tab goes away with its pane, and the moved pane gets focus. ⌥⌘T puts its new tab directly after the tab of the split, so ⌥⇧⌘T directly after it puts the pane back, at the right edge of the split.

The pane keeps its name. If it has none, the name that you gave the tab becomes the name of the pane. To put the pane at another edge, drag its grip. A zoom of the target tab ends, so that the new pane shows.

In the `compact` layout, the right-click menus have the same moves ([compact-menu](../compact-menu/README.md)). A right-click on the shown tab, or in its pane, has Move into left tab or Move into right tab, which runs `pane-to-tab.join`. A right-click on another tab has Move into current tab. It puts the clicked tab into the shown tab in the same way, and the clicked tab can be at any place in the space. The row runs `pane-to-tab.pull`, which has no key: compact-menu puts the tab in `shared("pane-to-tab.pull")`, because a mod command takes no arguments.

The key does nothing, and the rows do not show, for a tab with 2 or more panes, a tab that shows a mod, and the only tab of its space. ⌥⇧⌘T goes past a settled tab, as `tab.prev` does. [reopen-tab](../reopen-tab/README.md) does not record the tab as closed.

## Why it exists

Herdr has no command that moves a pane out of its tab. The grip at the top of a pane moves the pane only inside its tab: a drop on another pane swaps the two or puts it beside, and a drop on the tab bar cancels.

## How it works

One copy of the mod runs in a kept, invisible window (no frame, in the top-left corner), as [focus-last](../focus-last/README.md) does. The command in `keys.json` reaches that copy through `nextCommand()`. For ⌥⌘T, it runs four Herdr commands on the terminal of the focused pane:

1. `terminal.park` takes the pane away. The program runs on in herdr-core.
2. `terminal.keep` with `place: "tab"` gives the terminal a new tab.
3. `tab.rename` puts the name of the pane on the tab. `keep` names the tab after the terminal address, such as `t1ft`, and an empty name gives the tab its number back.
4. `pane.focus` shows the new tab.

The reverse move shows the target tab first, then runs `terminal.park`, `terminal.keep` with `place: "right"`, `pane.rename` and `pane.focus`. `keep` puts the terminal beside the pane that has the focus when it runs, and Herdr closes a tab when its last pane goes. When the focus left the target tab while `park` ran, the mod runs `keep` with `place: "tab"`: the terminal gets a tab of its own again, with the name of its former tab, and the focus stays where it went.

`park` and `keep` finish in the background, so the mod reads `panes()` every 50 ms until each result shows, for at most 5 seconds. In a test on 2026-12-13 with Herdr 0.1.21, the move took 0.6 seconds.

Two routes that look shorter do not move the pane, as tests on the same day showed: `terminal.keep` on a terminal that has a pane only focuses that pane, and a new `herdr.tab` label on the terminal (`hc label`) changes nothing in the window.

## If the tab does not come

When `keep` shows no pane within 5 seconds, the program runs with no pane, and the mod posts a toast with the terminal address. Click the toast to run `terminal.keep` again. `hc ls` lists the terminal, and `hc attach <address>` shows it in the terminal where you run the command.

When `park` takes longer than 5 seconds, the mod stops, and the pane can go later with no toast. Find the terminal with `hc ls` and run `herdr-app do terminal.keep --terminal <address> --place tab`.

## Start or check

```sh
herdr-app do mod.open --name pane-to-tab
herdr-app check ~/.config/herdr-app/mods/pane-to-tab
```

Run `mod.open` once after the first install, or when ⌥⌘T does nothing in the layout where the window runs. `herdr-app check` also runs a self-check of the rules that pick the pane and the tab. `herdr-app status` lists the window under `overlays` as `pane-to-tab`.
