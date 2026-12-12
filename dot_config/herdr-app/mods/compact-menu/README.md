# compact-menu

A clone of the shipped Herdr `menu` mod (Herdr 0.1.21), the right-click menu. [compact-spaces](../compact-spaces/README.md) opens it for a space. The menus of a tab and of a pane are still the shipped mod.

## Why it exists

The shipped menu has a fixed list of items, and a mod cannot add an item to it. This clone adds the [folders](../compact-spaces/README.md#folders) and the [sidebar tabs](../compact-spaces/README.md#sidebar-tabs) of compact-spaces to the menu of a space.

## What it adds

Above Close, the menu of a space shows Move to folder and Move to tab.

Move to folder has one row for each other folder that the spaces list shows, and No folder for a space in a folder. A click on a row, or ↑/↓ and Enter, puts the space in that folder or takes it out, as a drag does. The worktrees under the space go with it.

Move to tab has one row for each sidebar tab but the shown one. A click on a row, or ↑/↓ and Enter, puts the space in that tab, with the worktrees under it. The tab rows do not show while the sidebar tabs are off. No row of the two sections shows for a worktree, because a worktree goes with its checkout.

compact-spaces gives the folder rows in the prop `folders` (`id` null is No folder), and the tabs and the spaces in the props `moveTo` and `ids`. `folders.js` and `tabs.js` are copies of the compact-spaces files: chezmoi writes them from `folders.js.tmpl` and `tabs.js.tmpl`, because a mod cannot import a file from another mod. Edit the compact-spaces files only.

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
