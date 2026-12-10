# compact-tabs

A clone of the shipped Herdr `tabs` mod (Herdr 0.1.18), made with `mod.clone`. The `tabs` block of `../../layouts/compact.json` uses it.

## Why it exists

The shipped `tabs` mod shows the live terminal title only for an agent, so each Doom tab showed `emacsclient` and you could not tell the tabs apart. Copy Tab Name gives Herdr the ⌘⇧C key that copied the tab title in cmux, where a Karabiner rule ran `cmux-copy-title` until 2026-12-10 (see `dot_config/private_cmux/README.md`).

## What a tab shows

The clone also takes a title in the Doom frame title form and shows only the buffer name:

| Terminal title                | Tab label        |
| ----------------------------- | ---------------- |
| `config.org – Doom Emacs`     | `config.org`     |
| `*a – b* – Doom Emacs [test]` | `*a – b*`        |
| another title, such as `vim`  | the program name |

The rule is in `label.js`, which `picker-extras` also uses. The optional ` [<daemon>]` after the title is the name of a named daemon, and the tab drops it. A tab that you named with `tab.rename` keeps its name. Agent tabs follow the live agent title, as in the shipped mod.

A tab with a Doom frame title shows the Emacs icon that Herdr ships, in the purple of its Emacs tile (`#7f5ab6`). Herdr itself gives such a tab the generic program icon, because its program table has no `emacsclient` entry, or the shell icon for a tab that keys.json starts with `fish -C`, because the tab runs in the process group of fish. `picker-extras` shows the same icon.

## Copy the tab name

The palette entry Copy Tab Name (`compact-tabs.copy-name`) copies the label of the shown tab to the clipboard, as the tab bar shows it: the Doom buffer, the live agent title, or the name you gave. A toast shows the copied text. The command works only in a layout that shows this mod.

## Keep it in step with Doom

The `EMACS` pattern in `main.js` and the `sub` pattern in `dot_config/private_cmux/bin/executable_cmux-copy-title` match the frame title that `frame-title-format` in `dot_doom.d/config.org` sets (section Frame title). If you change one, change the others.

## Check and upgrade

```sh
herdr-app check ~/.config/herdr-app/mods/compact-tabs
```

The check also runs a self-check of the title rule, with the examples in the table above. Herdr does not update a clone. After a Herdr upgrade, compare `cloned_from.version` in `mod.json` with the shipped `tabs` mod and copy its changes by hand.
