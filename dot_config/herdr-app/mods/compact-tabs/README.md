# compact-tabs

A clone of the shipped Herdr `tabs` mod (Herdr 0.1.18), made with `mod.clone`. The `tabs` block of `../../layouts/compact.json` uses it. A right-click on a tab opens [compact-menu](../compact-menu/README.md), the clone of the shipped menu that adds Move into current tab.

## Why it exists

The shipped `tabs` mod shows the live terminal title only for an agent, so each Doom tab showed `emacsclient` and you could not tell the tabs apart. Copy tab name gives Herdr the ⌘⇧C key that copied the tab title in cmux.

## What a tab shows

The clone also takes a title in the Doom frame title form and shows only the buffer name:

| Terminal title                | Tab label        |
| ----------------------------- | ---------------- |
| `config.org – Doom Emacs`     | `config.org`     |
| `*a – b* – Doom Emacs [test]` | `*a – b*`        |
| another title, such as `vim`  | the program name |

The rule is in `../../lib/label.js`. chezmoi writes a copy of it here and in `picker-extras` from `label.js.tmpl`. The optional ` [<daemon>]` after the title is the name of a named daemon, and the tab drops it. A tab that you named with `tab.rename` keeps its name. Agent tabs follow the live agent title, as in the shipped mod.

A tab with a Doom frame title shows the Emacs icon that Herdr ships, in the purple of its Emacs tile (`#7f5ab6`). Herdr itself gives such a tab the generic program icon, because its program table has no `emacsclient` entry, or the shell icon for a tab that keys.json starts with `fish -C`, because the tab runs in the process group of fish. `picker-extras` shows the same icon.

A tab with a working agent shows a spinner. Agent spinners in Settings > Look puts a dot in its place (see [compact-agents](../compact-agents/README.md#agent-spinners)).

## Select a tab by number

| Key  | Command                          | Action                                                 |
| ---- | -------------------------------- | ------------------------------------------------------ |
| ⌘1…8 | `compact-tabs.tab-1` to `.tab-8` | tab 1 to 8 of the shown space, or the last tab         |
| ⌘9   | `compact-tabs.tab-last`          | the last tab of the shown space, with no toast         |
| ⌘⇧C  | `compact-tabs.copy-name`         | copy the label of the shown tab (see the next section) |

When the space has no tab with that number, ⌘1…8 open the last tab. A toast such as "No tab 5" tells you so and goes away after 2 seconds. The `tab.select` command of Herdr shows the error "no such tab" and stays on the shown tab. Settled tabs do not count, as in `tab.select`.

## Copy the tab name

The palette entry Copy tab name (`compact-tabs.copy-name`) copies the label of the shown tab to the clipboard, as the tab bar shows it: the Doom buffer, the live agent title, or the name you gave. A toast shows the copied text. The command works only in a layout that shows this mod.

## Keep it in step with Doom

The `EMACS` pattern in `../../lib/label.js` and the `EMACS` pattern of `jump-attention/main.js` match the frame title that `frame-title-format` in `dot_doom.d/config.org` sets (section Frame title). If you change one, change the others.

## Check and upgrade

```sh
herdr-app check ~/.config/herdr-app/mods/compact-tabs
```

The check also runs a self-check of the title rule, with the examples in the table above. Herdr does not update a clone. After a Herdr upgrade, compare `cloned_from.version` in `mod.json` with the shipped `tabs` mod and copy its changes by hand.
