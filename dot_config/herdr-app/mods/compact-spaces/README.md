# compact-spaces

A clone of the shipped Herdr `spaces` mod (Herdr 0.1.18). The `spaces` block of `../../layouts/compact.json` uses it. It adds folders, the uncommitted changes of each space, and keys that go by the order of the list.

## Why it exists

The shipped `spaces` mod shows a flat list. It shows the repo, the branch and the commits ahead of and behind the upstream, but not the uncommitted changes. This clone adds:

- Folders that you fill by drag and drop or by rules, as [herdr-space-folders](https://github.com/jankeesvw/herdr-space-folders) does.
- The changed files and lines of each space, so you see which spaces have work that is not committed.
- Next, previous and move keys in the order of the list. Herdr's own `space.next` and `space.move` use Herdr's order, which folders do not change.

## What a row shows

After the space name, the row shows the repo and the branch where they are not obvious, as in the shipped mod. Then it shows the uncommitted changes to tracked files:

| Part            | Color | Meaning                         |
| --------------- | ----- | ------------------------------- |
| files icon, `2` | dim   | number of changed tracked files |
| `+17`           | green | added lines                     |
| `−7`            | red   | deleted lines                   |

New (untracked) files do not count. A row with no changes shows nothing after the branch.

**Git counts.** The Git counts choice of the layout (`git_counts` in `../../layouts/compact.json`) selects the parts that a row shows: All (the default), Files, Lines (added and deleted), Added, Deleted or None. Set it in Settings > Look, in the card of the `compact` layout. ⌘O and ⌘⇧O still go by the changed files, also when the rows do not show them.

**Narrow sidebar.** The counts keep their width, and the name shortens with `…` down to 48 px. When the row has no room for all counts, it drops whole counts, the last one first: deleted lines, then added lines, then the files. The mod estimates the width of a count from its number of characters, so a row with a short name can drop a count a few px early.

**Slim rows and the rail.** A sidebar narrower than 160 px shows slim rows, so the names keep their room: the tabs take the place of the Spaces title, a machine row shows no `+` and no new-folder button, and a folder row shows no `+` and no count. A machine or folder row shows its chevron only while it is folded. A click on the row still folds it, and a right-click still opens its menu.

A sidebar narrower than 120 px shows the rail, not the rows. The shipped mods show the rail under 160 px, so from 120 px to 159 px the Herdr title bar and the footer of the sidebar already show their rail form. [compact-agents](../compact-agents/README.md) uses the same two widths: if you change `narrow` or `slim` in `main.js`, change them there too.

In the rail, each space is a cell with three parts, as an agent has in the rail of compact-agents:

- **Mark:** the mark of the Space marks choice, or the branch icon for a worktree. A rail narrower than 64 px shows no mark.
- **Number:** the place of the space among the spaces the list shows, so `⌥1` to `⌥8` select the spaces 1 to 8. `⌥9` selects the last space.
- **Status:** the status mark of the most urgent agent in the space, drawn as [compact-agents](../compact-agents/README.md) draws it in the rail. A space with no agent shows no mark.

The `+` of the header, the machine icons and the folder tiles stand in the column of the marks. In a rail narrower than 64 px, which shows no marks, they stand in the column of the numbers.

**Space marks.** Before the name, a row shows a coloured square with the first letter of the name, or with its leading emoji. The Space marks choice of the layout (`space_marks` in `../../layouts/compact.json`) changes the mark:

| Choice           | Mark                                                                                                       |
| ---------------- | ---------------------------------------------------------------------------------------------------------- |
| Letter (default) | the coloured square                                                                                        |
| Color            | a colour dot, as in the shipped Herdr layout; a leading emoji in place of the dot, and the name without it |
| None             | no mark; the name stands at the left edge of the row, or under the folder name for a space in a folder     |

The heads of the Go to… list (⌘P) follow the same choice. A layout without that option keeps the square.

## Folders

| To                                  | Do this                                                                                                      |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| make a folder                       | click the folder icon right of the + in the Spaces header or a machine header                                |
| put a space in a folder             | drag the space onto the folder, or right-click the space and select the folder under Move to folder          |
| put a space at a place and a folder | drag the space onto a space: it goes to that place and into that space's folder                              |
| take a space out of its folder      | drag it onto the dashed zone under the list or onto empty list space, or right-click it and select No folder |
| put the folders in order            | drag a folder onto another folder                                                                            |
| fold or unfold a folder             | click the folder                                                                                             |
| make a space in a folder            | click the + of the folder, or right-click the folder and select New space here                               |
| change the colour, edit, delete     | right-click the folder                                                                                       |

A folded folder shows a status mark when an agent in it works, is blocked or is done. A worktree space stays under its checkout, in the same folder.

### Move to folder

The menu of a space lists the other folders that the list shows for its machine: with the sidebar tabs on, the folders of the shown tab. No folder shows for a space in a folder. A row does what a drag does, so the space stays where you put it, also when a rule matches another folder. The menu of a worktree has no Move to folder.

### Folder rules

Edit folder has three fields. Name is the folder name. "Start new spaces in" is the folder where a new space from the + of the folder starts. "Collect spaces from" holds rules, separated by commas. A space goes in the folder whose rule matches its working folder (the live folder of its first terminal):

| Rule              | Matches                                                |
| ----------------- | ------------------------------------------------------ |
| `acme`            | a folder with this name at any depth, and all in it    |
| `~/code/acme`     | this path in any home (`/Users/x`, `/home/x`, `/root`) |
| `~/code/client-*` | `*` is one folder name                                 |

When the rules of two folders match, the deeper rule wins: `~/code/client` beats `~/code`. A drag beats the rules. A space that you drag out of a folder stays out, also when a rule matches it.

### New spaces

A space that Herdr's new-space key (⌘N) or the palette makes goes right under the space in front, in its folder. The + in the Spaces header and on a machine header make a space in no folder, at the end.

### Folder storage

The folders of this computer are in `compact-spaces.json` in the app home: `~/.config/herdr-app/compact-spaces.json`.

Another machine keeps its folders in `~/.config/herdr-compact-spaces.json` in its home, for every screen that shows its spaces. chezmoi does not manage these files. The mod reads the files again every 15 s.

## Sidebar tabs

Tabs such as Personal and Work in the Spaces and Agents headers, in the middle of the space between the list title and the header button. In a sidebar too narrow for all tabs, the tabs scroll sideways and the shown tab stays in view. Each tab shows its own spaces, their folders and the agents in them, so one Herdr window holds personal and work spaces. Turn them on or off with Sidebar tabs in Settings > Look, in the card of the `compact` layout (the `sidebar_tabs` option of `../../layouts/compact.json`). While they are off, the lists show every space.

| To                         | Do this                                                                                                               |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| show a tab                 | click it, or press ⌥⇧1…8 for tab 1 to 8, or ⌥⇧9 for the last tab                                                      |
| step through the tabs      | ⌥⇧] or ⌥⇧→ for the next tab, ⌥⇧[ or ⌥⇧← for the one before; all wrap                                                  |
| go back to the tab before  | `` ⌥⇧` ``                                                                                                             |
| put a space in a tab       | drag the space onto the tab, or right-click the space and select the tab under Move to tab                            |
| put a folder in a tab      | drag the folder onto the tab, or right-click the folder and select the tab under Move to tab: all its spaces go there |
| make, rename, delete a tab | right-click a tab                                                                                                     |
| put the tabs in order      | drag a tab onto another tab: it takes that place                                                                      |
| move a tab one place       | ⌃⇧← or ⌃⇧→ for the shown tab (both wrap), or right-click the tab and select Move left or Move right                   |

### Tab rules

- A space is in one tab. A space in no tab, and a space of a deleted tab, is in the first tab.
- A new space goes in the tab that shows.
- A folder shows in each tab that has a space in it. An empty folder shows in every tab.
- A worktree shows in the tab of its checkout. A move of the checkout takes its worktrees along, and the menu of a worktree has no Move to tab.
- When a space from another tab comes in front, for example from the picker or ⌘I, its tab shows.
- A tab shows the space that was last in front in it.
- A tab that does not show has a dot when a space in it needs you or is done.
- The Agents list shows only the agents of the shown tab.
- The Go to… list (⌘P) has a row for each tab, which opens and closes the spaces of that tab. Only the row of the shown tab starts open, or all rows with the Picker opens all tabs switch of the layout (see [picker-extras](../picker-extras/README.md#sidebar-tabs)).
- A tab drag works in the Spaces header and in the Agents header. A release outside the header moves nothing.
- A move keeps each space in its tab, also the spaces in no tab when another tab becomes the first one.
- ⌥⇧1…9 go by the place of a tab. After a move, ⌥⇧1 shows the tab that is now first, and ⌥⇧9 the tab that is now last.

### Tab storage

The tabs are in the shared key `compact-spaces.tabs` in `shared.json` in the app home.

### Menus

The right-click menu of a space is [compact-menu](../compact-menu/README.md), a clone of Herdr's own menu, because a mod cannot add an item to that menu. The folder menu is the menu of this mod. Both list the other tabs under Move to tab. The menu of a space also lists the other folders under Move to folder.

## Keys

The keys are in the `layout:compact` section of `../../keys.json`. A kept, invisible window copy of the mod takes them through `nextCommand()` (see [Hidden sidebar](#hidden-sidebar)).

| Key             | Command                                 | Does                                                           |
| --------------- | --------------------------------------- | -------------------------------------------------------------- |
| ⇧↓              | `compact-spaces.next`                   | shows the space below in the list; skips folded folders, wraps |
| ⇧↑              | `compact-spaces.prev`                   | shows the space above in the list                              |
| ⌥1…8            | `compact-spaces.space-N`                | shows space N of the list; skips folded folders                |
| ⌥9              | `compact-spaces.space-last`             | shows the last space of the list; skips folded folders         |
| ⌘O              | `compact-spaces.changes-next`           | shows the nearest space below with uncommitted changes, wraps  |
| ⌘⇧O             | `compact-spaces.changes-prev`           | shows the nearest space above with uncommitted changes, wraps  |
| ⌃⇧↓             | `compact-spaces.down`                   | moves the shown space one place down in its folder, wraps      |
| ⌃⇧↑             | `compact-spaces.up`                     | moves the shown space one place up in its folder, wraps        |
| ⌥⇧1…8           | `compact-spaces.tab-N`                  | shows sidebar tab N, while the tabs are on                     |
| ⌥⇧9             | `compact-spaces.tab-last`               | shows the last sidebar tab, while the tabs are on              |
| ⌥⇧] ⌥⇧[ ⌥⇧→ ⌥⇧← | `compact-spaces.tab-next`, `.tab-prev`  | shows the next or previous sidebar tab, wraps                  |
| `` ⌥⇧` ``       | `compact-spaces.tab-toggle`             | shows the sidebar tab that showed before, else the next one    |
| ⌃⇧← ⌃⇧→         | `compact-spaces.tab-left`, `.tab-right` | moves the shown sidebar tab one place left or right, wraps     |

`keys.json` binds `alt-shift-1` to `-9`. These keys reach Herdr only while no Raycast hotkey uses them, because Raycast acts before Herdr. The `layout:compact` section wins over `global`, so in this layout ⌥1…9 do not run `space.select:N`. A program in a Herdr terminal no longer gets M-! to M-( (⌥⇧1…9), M-~ (`` ⌥⇧` ``), M-S-<left> and M-S-<right> (⌥⇧← and ⌥⇧→), M-{ and M-} (⌥⇧[ and ⌥⇧]), nor C-S and an arrow (⌃⇧ and an arrow).

⌘O and ⌘⇧O go by the counts that the rows show: a space with changed tracked files. They look only at the spaces of the shown sidebar tab, also in a folded folder, and not in a folded machine. When no other space has changes, nothing happens. The counts can be up to 60 s late after an editor save (see How the git counts work).

A move stays in the folder. To move a space to another folder, drag it, or right-click it and select the folder under Move to folder. The palette lists the moves as Move space up and Move space down, and the tab moves as Move sidebar tab left and Move sidebar tab right. When the shown space closes, the space above it in the list comes in front, not the space that Herdr picks by its own order.

### Hidden sidebar

Herdr sends a mod command only to a copy that shows. Thus a kept, invisible window copy of the mod (no frame, in the top-left corner) takes the key commands, and the keys also work while the sidebar is hidden (⌘B). The `spaces` block opens that window at each start, so it needs no `mod.open`.

Each key builds the list again before it acts, so it goes by the order that the list shows, also while the list is hidden. If the sidebar was hidden since the start of Herdr, no list exists: ⇧↑ ⇧↓ and ⌥1…9 then go by Herdr's own order, and ⌘O ⌘⇧O and ⌃⇧↑ ⌃⇧↓ do nothing.

## Options

The shipped `↑N` (unpushed commits) and `↓N` (upstream commits not pulled) are off. To show them, set `"ahead": true` or `"behind": true` in the `props` of the `spaces` block in `../../layouts/compact.json`. When both are off, the mod does not run `git rev-list`.

## Files

| File           | Contents                                                                                       |
| -------------- | ---------------------------------------------------------------------------------------------- |
| `main.js`      | the shipped `spaces` code, with only the calls into the files below                            |
| `git.js`       | the uncommitted changes: the `git` commands, the two output parsers, the counts that fit a row |
| `folders.js`   | the folder data, the rules, the folders file and new spaces in a folder                        |
| `order.js`     | the order of the list: the keys, the moves, the space after a close, the place of a new space  |
| `folder-ui.js` | the folder rows, the folder menu, the edit dialog and the drop zone                            |
| `tabs.js`      | the sidebar tabs: their data, the tab of a space, the tab that follows the space in front      |
| `tabs-ui.js`   | the tabs after the list title, the tab menu, the name dialog and the call of the space menu    |

`folders.js`, `tabs.js` and `tabs-ui.js` are in `../../lib/`, because other mods use them too (see [Shared code](../README.md#shared-code)). chezmoi writes the copies here from their `.tmpl` files. Edit the files in `lib/` only.

The folder menu and the edit dialog are copies of this mod in an overlay: `init` and `render` of `main.js` hand them to `folder-ui.js`.

`.oxfmtrc.json` keeps the formatter off `main.js`, so `main.js` stays a plain diff against the shipped file. chezmoi does not copy the file, because its name starts with a dot.

## How the git counts work

The counts come from `git status --porcelain=v1 -z --no-renames --untracked-files=no` and, only when a file changed, `git diff HEAD --shortstat`. Both run with `--no-optional-locks`, `core.fsmonitor=false` and `diff.autoRefreshIndex=false`, so the mod never writes the index and cannot leave an `index.lock`.

The mod reads them again when a command or an agent turn ends, when something in `.git` changes, and every 60 s while the window is in front. A save from an editor does not change `.git`, so the counts can show up to 60 s late after one.

## Check and upgrade

```sh
herdr-app check ~/.config/herdr-app/mods/compact-spaces
```

The check also runs the self-checks of `git.js`, `folders.js`, `order.js` and `tabs.js`. Herdr does not update a clone. After a Herdr upgrade:

1. Compare `cloned_from.version` in `mod.json` with the version of Herdr.
2. Compare the shipped mod of the old version with `main.js`: `git diff --no-index <old shipped main.js> main.js` shows only the hooks.
3. Copy `~/.config/herdr-app/mods/spaces/main.js` of the new version over `main.js`, and add the hooks again.
4. Set `cloned_from.version`, then run the check.

## Not ported

From herdr-space-folders, these parts are not in this mod:

- A folder on this computer that takes in another machine, with its header and spaces. `hc machine ls` lists no other machine.
- Folders in the rail (a sidebar narrower than 120 px) show their tile, but take no drag.

`space.select` still uses Herdr's order.

## Credits and license

The folders, the rules, the keys in list order and the place of new and closed spaces come from [herdr-space-folders](https://github.com/jankeesvw/herdr-space-folders), with changes. Its code has this license:

> MIT License
>
> Copyright (c) 2026 Jankees van Woezik
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

`main.js` is Herdr's own `spaces` mod, under Herdr's license.
