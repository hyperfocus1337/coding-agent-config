# spaces-git

A clone of the shipped Herdr `spaces` mod (Herdr 0.1.18), made with `mod.clone`. The `spaces` block of `../../layouts/compact.json` uses it.

## Why it exists

The shipped `spaces` mod shows the repo and the branch of a space, and the commits ahead of and behind the upstream, but not the uncommitted changes. This clone shows the changed files and lines in the row, so you see which spaces have work that is not committed, without a look at their terminals.

## What a row shows

After the space name, the row shows the repo and the branch where they are not obvious, as in the shipped mod. Then it shows the uncommitted changes to tracked files:

| Part            | Color | Meaning                         |
| --------------- | ----- | ------------------------------- |
| files icon, `2` | dim   | number of changed tracked files |
| `+17`           | green | added lines                     |
| `−7`            | red   | deleted lines                   |

New (untracked) files do not count. A row with no changes shows nothing after the branch.

## Options

The shipped `↑N` (unpushed commits) and `↓N` (upstream commits not pulled) are off. To show them, set `"ahead": true` or `"behind": true` in the `props` of the `spaces` block in `../../layouts/compact.json`. When both are off, the mod does not run `git rev-list`.

## How it works

The counts come from `git status --porcelain=v1 -z --no-renames --untracked-files=no` and, only when a file changed, `git diff HEAD --shortstat`. Both run with `--no-optional-locks`, `core.fsmonitor=false` and `diff.autoRefreshIndex=false`, so the mod never writes the index and cannot leave an `index.lock`.

The mod reads them again when a command or an agent turn ends, when something in `.git` changes, and every 60 s while the window is in front. A save from an editor does not change `.git`, so the counts can show up to 60 s late after one.

## Check and upgrade

```sh
herdr-app check ~/.config/herdr-app/mods/spaces-git
```

The check also runs a self-check of the two output parsers. Herdr does not update a clone. After a Herdr upgrade, compare `cloned_from.version` in `mod.json` with the shipped `spaces` mod and copy its changes by hand. The formatter rewrapped the clone, so compare with `git diff --no-index -w`, or format a copy of the shipped file first.
