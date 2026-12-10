# picker-extras

A clone of the shipped Herdr `picker` mod (Herdr 0.1.18), the "Go to…" list. ⌘P in `../../keys.json` opens it.

## Why it exists

The shipped picker shows `tab.name`, which is the tab number for a tab that you did not name. This clone shows each tab with the label of the tab bar: the Doom buffer, the live agent title, the program name, or the name you gave. The label rule is in `../compact-tabs/label.js`. Herdr does not load a module from outside the mod folder, so `label.js.tmpl` makes chezmoi copy that file here.

A tab with no agent status shows its program icon from the tab bar, in place of a dim dot. Typing in the search field also matches the label.

A tab with a working agent shows a spinner. With Agent spinners off in the layout (`agent_spinners` in `../../layouts/compact.json`), it shows a dot in the working colour.

The palette entry "Go to space or tab…" (⌘⇧P) still opens the shipped picker, because Herdr writes the palette in `frame/` again at each start.

## List height

The shipped picker scrolls its list past 320 px. This clone reads the Picker height choice of the layout, `picker_height` in `../../layouts/compact.json`: 320, 480, 640 or Full. Full lets the list grow until the popup reaches 0.8 of the window height, the `overlay.height` of `mod.json`. A layout without that option keeps 320 px.

## Check and upgrade

```sh
herdr-app check ~/.config/herdr-app/mods/picker-extras
```

`.oxfmtrc.json` keeps the formatter off `main.js`, so `main.js` stays a plain diff against the shipped file. Herdr does not update a clone. After a Herdr upgrade, compare `cloned_from.version` in `mod.json` with the shipped `picker` mod and copy its changes by hand:

```sh
diff ~/.config/herdr-app/mods/picker/main.js ~/.config/herdr-app/mods/picker-extras/main.js
```
