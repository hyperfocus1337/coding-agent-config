# tab-to-space

A Herdr mod that moves a tab into another space. The terminals stay the same, so each program runs on and its scrollback goes with it.

| To move       | Do this                                                                                                            |
| ------------- | ------------------------------------------------------------------------------------------------------------------ |
| any tab       | in the `compact` layout, right-click the tab and select Move to space… ([compact-menu](../compact-menu/README.md)) |
| the shown tab | press ⌘⇧P and run Move tab to space… (`tab-to-space.choose`)                                                       |

Both open a dialog that lists the other spaces of this computer. With the [sidebar tabs](../compact-spaces/README.md#sidebar-tabs) on, the spaces of the shown sidebar tab come first, and each row shows the name of its sidebar tab at the right. Type to filter by the name of a space or of a sidebar tab. ↑ and ↓ move the selection, Enter or a click moves the tab, and Esc closes the dialog.

`tab-to-space.choose` has no key. To give it one, bind it in `../../keys.json`.

## What moves

The tab becomes the last tab of the other space. The shown space and the shown tab stay, and when the shown tab moves, Herdr shows the tab beside it. A toast names the space, and a click on the toast goes to the tab.

- The name that you gave the tab goes with it. A tab with no name gets the number of its new place.
- The name that you gave a pane goes with the pane.
- A split tab arrives with its panes side by side, each with the same width. The shape of the split does not move, and a zoom ends. To put a pane at another edge, drag its grip.
- The last tab of a space takes the space with it, because Herdr closes a space when its last tab goes.

The mod does not move a tab that shows a mod in one of its panes, and it does not move a tab from or to a space on another machine. For such a tab the menu has no row, and the palette command posts a toast.

## Why it exists

Herdr has no command that moves a tab to another space. `tab.move` and a drag of a tab change only the place of the tab in its space.

## How it works

One copy of the mod runs in a kept, invisible window (no frame, in the top-left corner), as [pane-to-tab](../pane-to-tab/README.md) does. The dialog is a second copy, with the tab in its props. A choice puts `{ tab, space }` in `shared("tab-to-space.move")` and runs `tab-to-space.move`, because a mod command takes no arguments and the dialog closes before the move ends. The copy in the kept window then does these steps:

1. `terminal.park` takes each pane of the tab away. The programs run on in herdr-core, and Herdr removes the `herdr.space` and `herdr.tab` labels of the terminals.
2. `hc label <terminal> herdr.space=<space> herdr.tab=<new id>` runs for each terminal, in the order of the panes. Herdr shows a terminal that has these labels, and it makes the tab, because it does not know the id. The id is `tb` and 32 random hex digits, the form of the ids of Herdr.
3. `tab.rename` and `pane.rename` put the names on the new tab and its panes.

`park` and the labels finish in the background, so the mod reads `panes()` every 50 ms until each result shows, for at most 5 seconds. In a test on 2026-12-14 with Herdr 0.1.21, the move of a tab with 2 panes took 1.3 seconds.

The labels alone do not move a tab, as a test on the same day showed: a new `herdr.space` label on a terminal that has a pane changes nothing in the window. Herdr keeps the shape of a split in the layout document of herdr-core, and no command puts a terminal that runs at a place in that document, so the panes arrive in one row.

`tabs.js` is a copy of the compact-spaces file. chezmoi writes it from `tabs.js.tmpl`, because a mod cannot import a file from another mod. Edit the compact-spaces file only.

## If the tab does not come

When a terminal shows no pane within 5 seconds, its program runs with no pane, and the mod posts a toast with the terminal address. Click the toast to run `terminal.keep`, which gives the terminal a tab in the shown space. `hc ls` lists the terminal, and `hc attach <address>` shows it in the terminal where you run the command.

When `park` fails for a pane, Herdr posts a toast, that pane stays in its tab, and the other panes move.

## Start or check

```sh
herdr-app do mod.open --name tab-to-space
herdr-app check ~/.config/herdr-app/mods/tab-to-space
```

Run `mod.open` once after the first install, or when a choice in the dialog does nothing in the layout where the window runs. `herdr-app check` also runs a self-check of the rules that pick the panes, the spaces and the rows of the dialog. `herdr-app status` lists the window under `overlays` as `tab-to-space`.
