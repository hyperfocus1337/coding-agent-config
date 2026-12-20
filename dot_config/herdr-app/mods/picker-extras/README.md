# picker-extras

A clone of the shipped Herdr `picker` mod (Herdr 0.1.18), the "Go to…" list. ⌘P in `../../keys.json` opens it.

## Why it exists

The shipped picker shows `tab.name`, which is the tab number for a tab that you did not name. This clone shows each tab with the label of the tab bar: the Doom buffer, the live agent title, the program name, or the name you gave. The label rule is in `../../lib/label.js`, which compact-tabs also uses. Herdr does not load a module from outside the mod folder, so `label.js.tmpl` makes chezmoi copy that file here.

A tab with no agent status shows its program icon from the tab bar, in place of a dim dot. Typing in the search field also matches the label.

The head of each space shows the mark of the sidebar: a coloured square with a letter, a colour dot with Space marks set to Color in the layout (`space_marks` in `../../layouts/compact.json`), or no mark with None.

A tab with a working agent shows a spinner. With Agent spinners off in the layout (`agent_spinners` in `../../layouts/compact.json`), it shows a dot in the working colour.

The palette entry "Go to space or tab…" (⌘⇧P) still opens the shipped picker, because Herdr writes the palette in `frame/` again at each start.

## List height

The shipped picker scrolls its list past 320 px. This clone reads the Picker height choice of the layout, `picker_height` in `../../layouts/compact.json`: 320, 480, 640 or Full. Full lets the list grow until the popup reaches 0.8 of the window height, the `overlay.height` of `mod.json`. A layout without that option keeps 320 px.

## Sidebar tabs

With the sidebar tabs of [compact-spaces](../compact-spaces/README.md#sidebar-tabs) on, the list has one row for each sidebar tab that has a space. The row shows the name of the tab and the number of its spaces. The row of the shown tab is first, and the others follow in the order of the tabs. A row opens and closes the spaces of its tab, and a filter shows only the spaces of the open tabs.

| To                               | Do this                                                                           |
| -------------------------------- | --------------------------------------------------------------------------------- |
| open or close one tab            | click its row, or press Enter on it                                               |
| open all tabs                    | press ctrl+t, or click "ctrl+t all tabs" beside Esc                               |
| close all tabs but the shown one | press ctrl+t while every row is open, or click "ctrl+t shown tab only" beside Esc |

With a filter, the number counts the spaces that match, and a tab with no match has no row. A closed tab thus still shows how many of its spaces match.

Each time the picker opens, only the row of the shown tab is open. With the Picker opens all tabs switch of the layout on (`picker_all_tabs` in `../../layouts/compact.json`), all rows start open. A layout without that option starts with the shown tab only.

The rows do not show when the Sidebar tabs switch is off, or in a layout without that switch. A jump to a space of another tab shows that tab in the sidebar.

`tabs.js.tmpl` makes chezmoi copy `../../lib/tabs.js` here, for the tab of each space. `rows.js` makes the tab and space rows and holds their self-check, which `herdr-app check` runs.

## Quiet spaces

A space is quiet when it has no agent: no terminal in it reports a status, so `spaces()` gives it no `status`. A space with only an idle agent is not quiet. The shipped picker folds the quiet spaces into one "earlier" row, which Enter or a click opens until the picker closes. A filter shows the quiet spaces that match without the row opened.

The quiet spaces of the other sidebar tabs do not fold: they show under the row of their tab.

This clone reads the Fold quiet spaces switch of the layout, `picker_fold_quiet` in `../../layouts/compact.json`. Off, the list has no "earlier" row and shows the quiet spaces after the spaces with an agent. A layout without that option keeps the fold.

## Check and upgrade

```sh
herdr-app check ~/.config/herdr-app/mods/picker-extras
```

`.oxfmtrc.json` keeps the formatter off `main.js`, so `main.js` stays a plain diff against the shipped file. Herdr does not update a clone. After a Herdr upgrade, compare `cloned_from.version` in `mod.json` with the shipped `picker` mod and copy its changes by hand:

```sh
diff ~/.config/herdr-app/mods/picker/main.js ~/.config/herdr-app/mods/picker-extras/main.js
```
