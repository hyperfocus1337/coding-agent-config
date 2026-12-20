# compact-menu

A clone of the shipped Herdr `menu` mod (Herdr 0.1.21), the right-click menu. [compact-spaces](../compact-spaces/README.md) opens it for a space. `../../layouts/compact.json` names it as `terminal_menu`, so it is also the right-click menu of a terminal. [compact-tabs](../compact-tabs/README.md) opens it for a tab.

## Why it exists

The shipped menu has a fixed list of items, and a mod cannot add an item to it. This clone adds the [folders](../compact-spaces/README.md#folders) and the [sidebar tabs](../compact-spaces/README.md#sidebar-tabs) of compact-spaces to the menu of a space, the two moves of [pane-to-tab](../pane-to-tab/README.md) to the menu of a terminal and the menu of a tab, and the move of [tab-to-space](../tab-to-space/README.md) to the menu of a tab.

## What it adds

Above Close, the menu of a space shows Move to folder and Move to tab.

Move to folder has one row for each other folder that the spaces list shows, and No folder for a space in a folder. A click on a row, or ↑/↓ and Enter, puts the space in that folder or takes it out, as a drag does. The worktrees under the space go with it.

Move to tab has one row for each sidebar tab but the shown one. A click on a row, or ↑/↓ and Enter, puts the space in that tab, with the worktrees under it. The tab rows do not show while the sidebar tabs are off. No row of the two sections shows for a worktree, because a worktree goes with its checkout.

Under Zoom, the menu of a terminal shows Move to new tab, with the key of `pane-to-tab.move` at the right. The row shows only for a terminal pane of a tab with 2 or more panes. A click gives the clicked pane focus and runs `pane-to-tab.move`, because that mod moves the focused pane. The row needs the kept window of pane-to-tab.

Above Close, the menu of a tab shows Move into current tab. The row shows only for a tab of the shown space that is not the shown tab and has one terminal pane. A click puts the pane of that tab into the shown tab, as a split on the right of the focused pane, and the clicked tab goes away. The row puts the tab in `shared("pane-to-tab.pull")` and runs `pane-to-tab.pull`, because a mod command takes no arguments. It needs the kept window of pane-to-tab.

The shown tab of one terminal pane has Move into left tab in both menus: above Close in the menu of the tab, and under Zoom in the menu of its terminal, with the key of `pane-to-tab.join` at the right. The row reads Move into right tab for the first tab of the space, and it does not show for the only tab. A click runs `pane-to-tab.join`.

Above Close, the menu of a tab also shows Move to space…. The row shows for a tab whose panes all hold a terminal, in a space of this computer, when this computer has another space. A click opens the dialog of [tab-to-space](../tab-to-space/README.md) for the clicked tab, and a choice there moves the tab. The key of `tab-to-space.choose` shows at the right when it has one; that key opens the dialog for the shown tab. The row needs the kept window of tab-to-space.

The rows of a terminal menu and of a tab menu are made when the menu opens and do not change while it is open. A row that goes away would put Close where the row under it was: Move to new tab when the other pane of the tab exits, as in the shipped terminal menu, or Move into current tab when its tab gets a second pane.

A layout root with `terminal_menu` replaces the whole terminal menu. A row that a later Herdr version adds to the menu of a pane shows only after the upgrade steps below. `overlay.height` in `mod.json` is 300, because a terminal menu can have 8 rows (267 px) and the default popup is at most 260 px high.

compact-spaces gives the folder rows in the prop `folders` (`id` null is No folder), and the tabs and the spaces in the props `moveTo` and `ids`. `folders.js` and `tabs.js` are copies of the files in `../../lib/`: chezmoi writes them from `folders.js.tmpl` and `tabs.js.tmpl`, because a mod cannot import a file from outside its folder. Edit the files in `lib/` only.

## Check and upgrade

```sh
herdr-app check ~/.config/herdr-app/mods/compact-menu
```

Herdr does not update a clone. After a Herdr upgrade:

1. Compare `cloned_from.version` in `mod.json` with the version of Herdr.
2. Run the diff below. It shows only the changes of this clone, and each has a `compact-menu` comment.
3. Copy the shipped `main.js` of the new version over `main.js`, and add the changes again.
4. Set `cloned_from.version`, then run the check.

```sh
diff ~/.config/herdr-app/mods/menu/main.js ~/.config/herdr-app/mods/compact-menu/main.js
```

`.oxfmtrc.json` keeps the formatter off `main.js`, so the diff stays small. chezmoi does not copy that file, because its name starts with a dot.
