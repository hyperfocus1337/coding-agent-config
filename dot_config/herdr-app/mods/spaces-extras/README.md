# spaces-extras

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

## Folders

| To                                  | Do this                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------- |
| make a folder                       | click the folder icon next to the + in the Spaces header                        |
| put a space in a folder             | drag the space onto the folder                                                  |
| put a space at a place and a folder | drag the space onto a space: it goes to that place and into that space's folder |
| take a space out of its folder      | drag it onto the dashed zone under the list, or onto empty list space           |
| put the folders in order            | drag a folder onto another folder                                               |
| fold or unfold a folder             | click the folder                                                                |
| make a space in a folder            | click the + of the folder, or right-click the folder and select New space here  |
| change the colour, edit, delete     | right-click the folder                                                          |

A folded folder shows a status mark when an agent in it works, is blocked or is done. A worktree space stays under its checkout, in the same folder.

**Rules.** Edit folder has three fields. Name is the folder name. "Start new spaces in" is the folder where a new space from the + of the folder starts. "Collect spaces from" holds rules, separated by commas. A space goes in the folder whose rule matches its working folder (the live folder of its first terminal):

| Rule              | Matches                                                |
| ----------------- | ------------------------------------------------------ |
| `acme`            | a folder with this name at any depth, and all in it    |
| `~/code/acme`     | this path in any home (`/Users/x`, `/home/x`, `/root`) |
| `~/code/client-*` | `*` is one folder name                                 |

When the rules of two folders match, the deeper rule wins: `~/code/client` beats `~/code`. A drag beats the rules. A space that you drag out of a folder stays out, also when a rule matches it.

**New spaces.** A space that Herdr's new-space key (⌘N) or the palette makes goes right under the space in front, in its folder. The + in the Spaces header and on a machine header make a space in no folder, at the end.

**Storage.** The folders of this computer are in `spaces-extras.json` in the app home: `~/.config/herdr-app/spaces-extras.json`, and `~/.config/herdr-app-work/spaces-extras.json` for the work instance. Each instance has its own core session and its own space ids, so each keeps its own folders.

Another machine keeps its folders in `~/.config/herdr-spaces-extras.json` in its home, for every screen that shows its spaces. chezmoi does not manage these files. The mod reads the files again every 15 s.

## Keys

The keys are in the `layout:compact` section of `../../keys.json`. They reach the mod through `nextCommand()`, so they work only while the spaces list shows.

| Key    | Command              | Does                                                           |
| ------ | -------------------- | -------------------------------------------------------------- |
| ⇧↓ ⌥⌘] | `spaces-extras.next` | shows the space below in the list; skips folded folders, wraps |
| ⇧↑ ⌥⌘[ | `spaces-extras.prev` | shows the space above in the list                              |
| ⌃⇧↓    | `spaces-extras.down` | moves the shown space one place down in its folder, wraps      |
| ⌃⇧↑    | `spaces-extras.up`   | moves the shown space one place up in its folder, wraps        |

A move stays in the folder. To move a space to another folder, drag it. The palette lists the moves as Move Space Up and Move Space Down. When the shown space closes, the space above it in the list comes in front, not the space that Herdr picks by its own order.

## Options

The shipped `↑N` (unpushed commits) and `↓N` (upstream commits not pulled) are off. To show them, set `"ahead": true` or `"behind": true` in the `props` of the `spaces` block in `../../layouts/compact.json`. When both are off, the mod does not run `git rev-list`.

## Files

| File           | Contents                                                                                      |
| -------------- | --------------------------------------------------------------------------------------------- |
| `main.js`      | the shipped `spaces` code, with only the calls into the files below                           |
| `git.js`       | the uncommitted changes: the `git` commands, the two output parsers and their self-check      |
| `folders.js`   | the folder data, the rules, the folders file and new spaces in a folder                       |
| `order.js`     | the order of the list: the keys, the moves, the space after a close, the place of a new space |
| `folder-ui.js` | the folder rows, the folder menu, the edit dialog and the drop zone                           |

The folder menu and the edit dialog are copies of this mod in an overlay: `init` and `render` of `main.js` hand them to `folder-ui.js`.

`.oxfmtrc.json` keeps the formatter off `main.js`, so `main.js` stays a plain diff against the shipped file. chezmoi does not copy the file, because its name starts with a dot.

## How the git counts work

The counts come from `git status --porcelain=v1 -z --no-renames --untracked-files=no` and, only when a file changed, `git diff HEAD --shortstat`. Both run with `--no-optional-locks`, `core.fsmonitor=false` and `diff.autoRefreshIndex=false`, so the mod never writes the index and cannot leave an `index.lock`.

The mod reads them again when a command or an agent turn ends, when something in `.git` changes, and every 60 s while the window is in front. A save from an editor does not change `.git`, so the counts can show up to 60 s late after one.

## Check and upgrade

```sh
herdr-app check ~/.config/herdr-app/mods/spaces-extras
```

The check also runs the self-checks of `git.js`, `folders.js` and `order.js`. Herdr does not update a clone. After a Herdr upgrade:

1. Compare `cloned_from.version` in `mod.json` with the version of Herdr.
2. Compare the shipped mod of the old version with `main.js`: `git diff --no-index <old shipped main.js> main.js` shows only the hooks.
3. Copy `~/.config/herdr-app/mods/spaces/main.js` of the new version over `main.js`, and add the hooks again.
4. Set `cloned_from.version`, then run the check.

## Not ported

From herdr-space-folders, these parts are not in this mod:

- A folder on this computer that takes in another machine, with its header and spaces. `hc machine ls` lists no other machine.
- Folders in the rail (a sidebar narrower than 160 px) show their tile, but take no drag.

`space.select` (⌥⌘1…9) and the numbers in the rail still use Herdr's order.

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
