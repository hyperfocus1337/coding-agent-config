# Herdr shortcut keys

What the rebindings in [`../keys.json`](../keys.json) cost, and which keys are free for a new action. The bound keys are listed in the [README](../README.md#keys).

## How Herdr reads the keys

`keys.json` replaces the Herdr default file as a whole, so a key with no line in it has no Herdr action. To unbind a default, delete its line. There is no `null` as in cmux. The file has three sections:

| Section          | Active while               | Wins over                  |
| ---------------- | -------------------------- | -------------------------- |
| `terminal`       | a terminal has focus       | `layout:compact`, `global` |
| `layout:compact` | the `compact` layout shows | `global`                   |
| `global`         | always                     |                            |

A key in `terminal` takes the key from a `global` action while a terminal has focus. This is by design, so `keys.error` does not report it. A key with no line goes to the program in the terminal. In the Kitty keyboard mode, which kkp turns on for Doom, Herdr sends ⌘ to the program as Super.

The macOS menu bar runs the Herdr commands and shows the key that `keys.json` binds to each. Herdr has no Undo, Save or Find Next command, so ⌘Z, ⌘S and ⌘G have no meaning in Herdr unless a line binds them. Before Herdr, only the macOS system keys, Karabiner and the global hotkeys of other apps, such as Raycast, act.

## What the rebindings cost

The Herdr defaults are `defaults/keys.macos.json` of Herdr 0.1.18 in [herdrdev/herdr-app](https://github.com/herdrdev/herdr-app/blob/master/defaults/keys.macos.json).

| Keys       | Herdr default                  | What it did                        | Now                                                                                                      | Replacement                             |
| ---------- | ------------------------------ | ---------------------------------- | -------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| ⌘⇧[ ⌘⇧]    | `tab.prev`, `tab.next`         | Went to the previous or next tab   | `terminal` sends C-M-← C-M-→ for the Doom buffer keys. No action elsewhere.                              | ⇧← ⇧→                                   |
| ⌃Tab ⌃⇧Tab | `tab.next`, `tab.prev`         | Went to the next or previous tab   | `terminal` sends `C-<tab>` and `C-S-<tab>`. The `global` line acts only outside a terminal.              | ⇧→ ⇧←                                   |
| ⌃1…9       | `space.select:N`               | Went to space N                    | Goes to the program                                                                                      | ⌥⌘1…9, in a layout other than `compact` |
| ⌥⌘[ ⌥⌘]    | `space.prev`, `space.next`     | Went to the previous or next space | In `layout:compact`, the previous or next sidebar tab (`compact-spaces`). The default in another layout. | ⇧↑ ⇧↓                                   |
| ⌥⌫         | `send:\u0017` (C-w)            | Deleted back to the last space     | Sends ESC DEL (M-DEL), which deletes one word, as in cmux                                                | none needed                             |
| ⌥← ⌥→      | `send:\u001bb`, `send:\u001bf` | Sent M-b and M-f                   | No line. Herdr itself sends the same text as Ghostty, as a key log of 2026-11-27 showed.                 | none needed                             |
| ⌘P         | `mod.open:picker`              | Opened the picker                  | `mod.open:picker-extras`, a clone with the tab bar labels                                                | none needed                             |
| ⌘V         | `terminal.paste`               | Pasted the clipboard               | `paste-image.paste`, which pastes text as before                                                         | none needed                             |

This config also takes keys from the program in the terminal. The Herdr defaults leave these keys to the program:

| Keys        | Action here                                                                        | What the program loses                                                                                                                                             |
| ----------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ⇧← ⇧→ ⇧↑ ⇧↓ | `tab.prev`, `tab.next`, the space above or below                                   | Shift+arrow, for example shift-select in Emacs                                                                                                                     |
| ⌃⇧↑ ⌃⇧↓     | move the space up or down, in `layout:compact` only                                | C-S-up and C-S-down                                                                                                                                                |
| ⇧⌥↑ ⇧⌥↓     | `agent.prev`, `agent.next`, the same as ⌘[ ⌘]                                      | M-S-<up> and M-S-<down>: the table row keys of `config.org` in markdown, and of org mode                                                                           |
| ⇧⌥← ⇧⌥→     | the previous or next sidebar tab (`compact-spaces`), in `layout:compact` only      | M-S-<left> and M-S-<right>: the table column keys of `config.org` in markdown, and of org mode                                                                     |
| ⇧⌥[ ⇧⌥]     | the previous or next sidebar tab (`compact-spaces`), in `layout:compact` only      | M-{ and M-}, the Emacs paragraph keys. `config.org` binds neither                                                                                                  |
| ⌃⇧← ⌃⇧→     | move the shown sidebar tab left or right, in `layout:compact` only                 | C-S-left and C-S-right, for example shift-select by word in Emacs. `config.org` binds neither                                                                      |
| ⌥\`         | `focus-last.back`                                                                  | the dead key for a grave accent (à) on the US layout, checked in the app                                                                                           |
| ⌘\`         | `focus-last.tab`                                                                   | s-\` in Kitty mode, which `config.org` does not bind. macOS has "Move focus to next window" on this key, but Herdr gets it first, checked in the app on 2026-12-11 |
| ⌥⌘\`        | the last-shown sidebar tab (`compact-spaces.tab-toggle`), in `layout:compact` only | s-M-\` in Kitty mode, which `config.org` does not bind, checked in the app on 2026-12-12                                                                           |
| ⌥⇧\`        | `focus-last.agent`                                                                 | M-~, which `config.org` does not bind                                                                                                                              |

## Free keys for new actions

Sources, checked 2026-12-02: the Herdr 0.1.18 defaults `defaults/keys.macos.json` and the Keys section of `defaults/AGENTS.md` in [herdrdev/herdr-app](https://github.com/herdrdev/herdr-app), [`../keys.json`](../keys.json), the Karabiner rules in `~/.config/karabiner/assets/complex_modifications/`, which the chezmoi source `~/.local/share/chezmoi` manages, and the macOS system keys. `herdr-app status` and `keys.error` report an invalid file only, not a key that another section or macOS takes, so test a new shortcut in the app.

### ⌘ plus a letter

| Tier                                   | Keys                                 |
| -------------------------------------- | ------------------------------------ |
| Free, no cost                          | ⌘L, ⌘R, ⌘Z                           |
| Free in Herdr, read by Doom            | ⌘K                                   |
| Taken by `terminal` while it has focus | ⌘A, ⌘C, ⌘F, ⌘V, ⌘X                   |
| Taken by Herdr navigation              | ⌘B, ⌘D, ⌘N, ⌘P, ⌘T, ⌘W, ⌘1…9, ⌘[, ⌘] |
| Taken by the app keys of Herdr         | ⌘H, ⌘M, ⌘Q                           |
| Taken by this config                   | ⌘E, ⌘G, ⌘I, ⌘J, ⌘O, ⌘S, ⌘U, ⌘Y       |

What each key does per section. An empty cell means that the section does not bind the key. "(compact)" marks a key of the `layout:compact` section, which wins over `global`. "here:" names the action that this config put on the key.

| Key  | `global`                                          | `terminal`                                  |
| ---- | ------------------------------------------------- | ------------------------------------------- |
| ⌘A   |                                                   | `terminal.select_all`                       |
| ⌘B   | `layout.toggle:sidebar`                           |                                             |
| ⌘C   |                                                   | `terminal.copy`                             |
| ⌘D   | `pane.split:right`                                |                                             |
| ⌘E   | here: `tab.new` with `doom`                       |                                             |
| ⌘F   |                                                   | `terminal.search`                           |
| ⌘G   | here: `tab.new` with `doom -w magit cd`           |                                             |
| ⌘H   | `app.hide`                                        |                                             |
| ⌘I   | here: `jump-attention.next`                       |                                             |
| ⌘J   | here: `tab.new` with `cbx pi .`                   |                                             |
| ⌘K   |                                                   | no line, Doom reads s-k in Kitty mode       |
| ⌘L   |                                                   |                                             |
| ⌘M   | `window.minimize`                                 |                                             |
| ⌘N   | `space.new`                                       |                                             |
| ⌘O   | here: `compact-spaces.changes-next` (compact)     |                                             |
| ⌘P   | `mod.open:picker`, here: `mod.open:picker-extras` |                                             |
| ⌘Q   | `app.quit`                                        |                                             |
| ⌘R   |                                                   |                                             |
| ⌘S   | here: `tab.new` with `cbx cd .`                   |                                             |
| ⌘T   | `tab.new`                                         |                                             |
| ⌘U   | here: `tab.new` with `cbx omp .`                  |                                             |
| ⌘V   |                                                   | `terminal.paste`, here: `paste-image.paste` |
| ⌘W   | `tab.close`, here: `pane.close`                   |                                             |
| ⌘X   |                                                   | here: `send:` M-x                           |
| ⌘Y   | here: `tab.new` with `cbx claude .`               |                                             |
| ⌘Z   |                                                   |                                             |
| ⌘1…9 | `tab.select:N`                                    |                                             |
| ⌘[   | `agent.prev`                                      |                                             |
| ⌘]   | `agent.next`                                      |                                             |

A `global` action on ⌘A, ⌘C, ⌘F, ⌘V or ⌘X acts only while no terminal has focus. Move the `terminal` line to another key first. ⌘K has no Herdr line, so Doom with kkp gets it as s-k and opens or closes its sidebar. A `global` action on ⌘K costs that key in terminal Doom.

### ⌘⇧ plus a letter

Free with no cost: ⌘⇧A, ⌘⇧B, ⌘⇧E, ⌘⇧F, ⌘⇧G, ⌘⇧H, ⌘⇧K, ⌘⇧M, ⌘⇧N, ⌘⇧R, ⌘⇧S, ⌘⇧V, ⌘⇧X, ⌘⇧Z. The taken letters:

| Key | `global`                                             | macOS   |
| --- | ---------------------------------------------------- | ------- |
| ⌘⇧C | here: `compact-tabs.copy-name` (compact)             |         |
| ⌘⇧D | `pane.split:down`                                    |         |
| ⌘⇧I | here: `jump-attention.prev`                          |         |
| ⌘⇧J | here: `tab.new` with `pi`                            |         |
| ⌘⇧L | `layout.switch`                                      |         |
| ⌘⇧O | here: `compact-spaces.changes-prev` (compact)        |         |
| ⌘⇧P | `app.palette`                                        |         |
| ⌘⇧Q |                                                      | Log Out |
| ⌘⇧T | here: `reopen-tab.reopen`                            |         |
| ⌘⇧U | here: `tab.new` with `omp`                           |         |
| ⌘⇧W | `pane.close`, here: `tab.close`                      |         |
| ⌘⇧Y | here: `tab.new` with `claude --permission-mode auto` |         |

Other ⌘⇧ keys that are taken: ⌘⇧[ ⌘⇧] (`terminal`, C-M-arrow), ⌘⇧, ⌘⇧. (`tab.move`), ⌘⇧/ (`app.help`) and ⌘⇧Enter (`pane.zoom`). On macOS, Herdr reads `cmd-shift-]` and `cmd-}` as the same keypress.

### ⌥⌘ plus a letter

Free with no cost: every letter except ⌥⌘D (macOS shows or hides the Dock), ⌥⌘E (here: `jump-attention.emacs`), ⌥⌘H (`app.hide_others`) and ⌥⌘T (here: `pane-to-tab.move`). Other ⌥⌘ keys that are taken: ⌥⌘[ ⌥⌘] (here: the previous or next sidebar tab of `compact-spaces` in `layout:compact`, and `space.prev`, `space.next` in another layout), ⌥⌘ and an arrow (`pane.go`), ⌥⌘1…9 (here: the `compact-spaces` sidebar tab keys in `layout:compact`, and `space.select:N` in another layout) and ⌥⌘\` (here: `compact-spaces.tab-toggle` in `layout:compact`).

### ⌃⌘ plus a letter

Free with no cost: every letter except ⌃⌘Q (macOS Lock Screen). Herdr binds no ⌃⌘ key, and macOS adds no Enter Full Screen on ⌃⌘F to Herdr, as a test in a terminal tab showed.

### Three modifiers plus a letter

| Layer | Taken                                                                                     | Free                 |
| ----- | ----------------------------------------------------------------------------------------- | -------------------- |
| ⌥⇧⌘   | Q, log out without a prompt (macOS); T, here: `pane-to-tab.join`; the arrows, `pane.swap` | every other letter   |
| ⌃⇧⌘   | nothing                                                                                   | every letter and 1…9 |
| ⌃⌥⌘   | the arrows ← →, Raycast window moves                                                      | every letter         |

The Karabiner rules `bypass_mac_shift_option_bug.json` and `bypass_mac_option_bug.json` are off since 2026-12-11. While they are on, they act in every app: the first turns ⇧⌥ and a key into ⌃⇧⌘ and that key, and the second turns ⌥ and a key into ⌃⌥⇧ and that key. An action on ⌃⇧⌘ or ⌃⌥⇧ then also fires on ⇧⌥ or ⌥ and the same key.

### Keys without ⌘

Do not take these keys for an action:

- ⌃ and a letter goes to the program. Shells and editors use ⌃C, ⌃D, ⌃L, ⌃R, ⌃W, ⌃A, ⌃E, ⌃U, ⌃K, ⌃Z and ⌃[ (Escape).
- ⌥ and a letter is a Raycast hotkey for every letter except A, and so are ⌥1, ⌥2 and ⌥3 (see `cheatsheets/raycast/hotkeys.md` in the notebook repository). Raycast acts before Herdr. ⌥A types a character on macOS.
- ⇧⌥ and a letter is a Raycast hotkey for every letter except U, V and Z, and so are ⇧⌥1 to ⇧⌥5.
- ⇧ and an arrow, F2 and ⇧F2 are taken by this config and the Herdr defaults.
- `` ⇧⌥` `` is taken by `focus-last.agent`. A program in a terminal no longer gets M-~.
- ⇧⌥↑ and ⇧⌥↓ are taken by `agent.prev` and `agent.next`. A program in a terminal no longer gets M-S-<up> and M-S-<down>.
- ⇧⌥← and ⇧⌥→ are taken by the `compact-spaces` sidebar tab keys in `layout:compact`. A program in a terminal no longer gets M-S-<left> and M-S-<right>.
- ⇧⌥[ and ⇧⌥] are taken by the `compact-spaces` sidebar tab keys in `layout:compact`. A program in a terminal no longer gets M-{ and M-}.

### Pairs with no cost

Each pair below is free on both keys, so it needs no deleted line and loses no function.

| Pattern                 | Letters                           |
| ----------------------- | --------------------------------- |
| ⌘ and ⌘⇧, same letter   | R, Z                              |
| ⌥⌘ and ⌥⇧⌘, same letter | every letter except D, E, H, Q, T |
| ⌥⌘ and ⌃⌘, same letter  | every letter except D, E, H, Q, T |

Unlike cmux, Herdr has free ⌘ and ⌘⇧ pairs. They keep the ⇧ convention of Claude and Pi with two modifiers.

### Two-step chords

The Keys section of the Herdr `AGENTS.md` shows no chord syntax. Each key name in `keys.json` is one keypress.

### Rules of thumb

- Give a pair of related actions the same letter with and without ⇧, as Claude and Pi have. Go to Pairs with no cost first.
- Put an app action in `global` only on a key that `terminal` does not use. Put a key that the program must get in `terminal`, as `send:<text>` or `terminal`.
- Before you take a free ⌘ key, look for an `s-` binding of that key in `dot_doom.d/config.org`. Terminal Doom gets the free ⌘ keys as Super.
- Do not take ⌘[ or ⌘]: they are `agent.prev` and `agent.next`.
- Delete the replaced default line first, then add the new line, then record the trade in the table under What the rebindings cost.
- After `chezmoi apply`, check that `keys.error` does not exist and that the macOS menu bar shows the new key next to its command. The menu shows keys for string actions only.
