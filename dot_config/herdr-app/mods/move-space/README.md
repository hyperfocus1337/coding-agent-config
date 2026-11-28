# move-space

A Herdr mod, like cmux `moveWorkspaceUp` and `moveWorkspaceDown`:

| Key | Command           | Moves the shown space    |
| --- | ----------------- | ------------------------ |
| ⌃⇧↑ | `move-space.up`   | one place up, wrapping   |
| ⌃⇧↓ | `move-space.down` | one place down, wrapping |

The palette lists them as Move Space Up and Move Space Down. From the first space, up moves the space to the end, as `tab.move` with `by` does for tabs.

## Why it exists

Herdr has no command to move a space one place, as cmux `moveWorkspaceUp` and `moveWorkspaceDown` do. `space.move` takes only an absolute index (1 = first) and, unlike `tab.move`, has no `by`, so a key in `keys.json` cannot move the space relative to its position.

## How it works

One copy of the mod runs in a kept, invisible window (no frame, in the top-left corner), as [focus-last](../focus-last/README.md) does. The two commands in `keys.json` reach that copy through `nextCommand()`. It finds the position of the focused space in `spaces()` and runs `space.move` with the position above or below it.

A copy that `mod.open` starts only opens the window and closes itself. A layout switch closes the window, and Herdr opens it again when that layout shows again, so the keys do nothing in another layout.

## Start or check

```sh
herdr-app do mod.open --name move-space
herdr-app check ~/.config/herdr-app/mods/move-space
```

Run `mod.open` once after the first install, or when ⌃⇧↑ does nothing in the layout where the window runs. `herdr-app check` also runs a self-check of the index rules. `herdr-app status` lists the window under `overlays` as `move-space`.
