# Herdr free keys

The keys that are free for a new Herdr action, and the keys that are taken. What each rebinding costs is in [key-costs.md](key-costs.md), and how Herdr reads `keys.json` is in [How Herdr reads the keys](key-costs.md#how-herdr-reads-the-keys).

Sources, checked 2026-12-02: the Herdr 0.1.18 defaults `defaults/keys.macos.json` and the Keys section of `defaults/AGENTS.md` in [herdrdev/herdr-app](https://github.com/herdrdev/herdr-app), [`../keys.json`](../keys.json), the Karabiner rules in `~/.config/karabiner/assets/complex_modifications/`, which the chezmoi source `~/.local/share/chezmoi` manages, and the macOS system keys. `herdr-app status` and `keys.error` report an invalid file only, not a key that another section or macOS takes, so test a new shortcut in the app.

## ⌘ plus a letter

| Tier                                   | Keys                                 |
| -------------------------------------- | ------------------------------------ |
| Free, no cost                          | ⌘L, ⌘R, ⌘Z                           |
| Free in Herdr, read by Doom            | ⌘K                                   |
| Taken by `terminal` while it has focus | ⌘A, ⌘C, ⌘F, ⌘V, ⌘X                   |
| Taken by Herdr navigation              | ⌘B, ⌘D, ⌘N, ⌘P, ⌘T, ⌘W, ⌘1…9, ⌘[, ⌘] |
| Taken by the app keys of Herdr         | ⌘H, ⌘M, ⌘Q                           |
| Taken by this config                   | ⌘E, ⌘G, ⌘I, ⌘J, ⌘O, ⌘S, ⌘U, ⌘Y, ⌘\\  |

What each key does per section. An empty cell means that the section does not bind the key. "(compact)" marks a key of the `layout:compact` section, which wins over `global`. "here:" names the action that this config put on the key.

| Key  | `global`                                                       | `terminal`                                  |
| ---- | -------------------------------------------------------------- | ------------------------------------------- |
| ⌘A   |                                                                | `terminal.select_all`                       |
| ⌘B   | `layout.toggle:sidebar`                                        |                                             |
| ⌘C   |                                                                | `terminal.copy`                             |
| ⌘D   | `pane.split:right`                                             |                                             |
| ⌘E   | here: `tab.new` with `doom`                                    |                                             |
| ⌘F   |                                                                | `terminal.search`                           |
| ⌘G   | here: `tab.new` with `doom -w magit cd`                        |                                             |
| ⌘H   | `app.hide`                                                     |                                             |
| ⌘I   | here: `jump-attention.next`                                    |                                             |
| ⌘J   | here: `tab.new` with `cbx pi .`                                |                                             |
| ⌘K   |                                                                | no line, Doom reads s-k in Kitty mode       |
| ⌘L   |                                                                |                                             |
| ⌘M   | `window.minimize`                                              |                                             |
| ⌘N   | `space.new`                                                    |                                             |
| ⌘O   | here: `compact-spaces.changes-next` (compact)                  |                                             |
| ⌘P   | `mod.open:picker`, here: `mod.open:picker-extras`              |                                             |
| ⌘Q   | `app.quit`                                                     |                                             |
| ⌘R   |                                                                |                                             |
| ⌘S   | here: `tab.new` with `cbx cd .`                                |                                             |
| ⌘T   | `tab.new`                                                      |                                             |
| ⌘U   | here: `tab.new` with `cbx omp .`                               |                                             |
| ⌘V   |                                                                | `terminal.paste`, here: `paste-image.paste` |
| ⌘W   | `tab.close`, here: `pane.close`                                |                                             |
| ⌘X   |                                                                | here: `send:` M-x                           |
| ⌘Y   | here: `tab.new` with `cbx claude .`                            |                                             |
| ⌘Z   |                                                                |                                             |
| ⌘1…9 | `tab.select:N`                                                 |                                             |
| ⌘[   | `agent.prev`, here: `compact-agents.prev` (compact)            |                                             |
| ⌘]   | `agent.next`, here: `compact-agents.next` (compact)            |                                             |
| ⌘\\  | here: `agent.select:1`, and `compact-agents.agent-1` (compact) |                                             |

A `global` action on ⌘A, ⌘C, ⌘F, ⌘V or ⌘X acts only while no terminal has focus. Move the `terminal` line to another key first. ⌘K has no Herdr line, so Doom with kkp gets it as s-k and opens or closes its sidebar. A `global` action on ⌘K costs that key in terminal Doom.

## ⌘⇧ plus a letter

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

## ⌥⌘ plus a letter

Free with no cost: every letter except A, D, E, H, M, O, P, T and Z. The taken keys:

| Key                 | `global`                     | `layout:compact`                             | macOS                                                 |
| ------------------- | ---------------------------- | -------------------------------------------- | ----------------------------------------------------- |
| ⌥⌘D                 |                              |                                              | Show or hide the Dock                                 |
| ⌥⌘E                 | here: `jump-attention.emacs` |                                              |                                                       |
| ⌥⌘H                 | `app.hide_others`            |                                              |                                                       |
| ⌥⌘A ⌥⌘M ⌥⌘O ⌥⌘P ⌥⌘Z |                              |                                              | Raycast: Paper, MacWhisper, OrbStack, 1Password, Zoom |
| ⌥⌘T                 | here: `pane-to-tab.move`     |                                              |                                                       |
| ⌥⌘[ ⌥⌘]             | `space.prev`, `space.next`   | here: `compact-spaces.tab-prev`, `.tab-next` |                                                       |
| ⌥⌘1…9               | here: `agent.select:N`       | here: `compact-agents.agent-N`               |                                                       |
| ⌥⌘\`                | here: `focus-last.agent`     |                                              |                                                       |
| ⌥⌘ and an arrow     | `pane.go`                    |                                              |                                                       |

A `layout:compact` key wins over the `global` key while the `compact` layout shows.

## ⌃⌘ plus a letter

Free with no cost: every letter except ⌃⌘Q (macOS Lock Screen). Herdr binds no ⌃⌘ key, and macOS adds no Enter Full Screen on ⌃⌘F to Herdr, as a test in a terminal tab showed.

## Three modifiers plus a letter

| Layer | Taken                                                                                     | Free                 |
| ----- | ----------------------------------------------------------------------------------------- | -------------------- |
| ⌥⇧⌘   | Q, log out without a prompt (macOS); T, here: `pane-to-tab.join`; the arrows, `pane.swap` | every other letter   |
| ⌃⇧⌘   | nothing                                                                                   | every letter and 1…9 |
| ⌃⌥⌘   | the arrows ← →, Raycast window moves                                                      | every letter         |

The Karabiner rules `bypass_mac_shift_option_bug.json` and `bypass_mac_option_bug.json` are off since 2026-12-11. While they are on, they act in every app: the first turns ⇧⌥ and a key into ⌃⇧⌘ and that key, and the second turns ⌥ and a key into ⌃⌥⇧ and that key. An action on ⌃⇧⌘ or ⌃⌥⇧ then also fires on ⇧⌥ or ⌥ and the same key.

## Keys without ⌘

Do not take these keys for an action:

- ⌃ and a letter goes to the program. Shells and editors use ⌃C, ⌃D, ⌃L, ⌃R, ⌃W, ⌃A, ⌃E, ⌃U, ⌃K, ⌃Z and ⌃[ (Escape).
- ⌥ and a letter is a Raycast hotkey for every letter except A and T (see `cheatsheets/raycast/hotkeys.md` in the notebook repository, and `conflicts.md` next to it for the keys of other apps that these hotkeys turn off). Raycast acts before Herdr. ⌥A and ⌥T type a character on macOS.
- ⇧⌥ and a letter is a Raycast hotkey for every letter except U, V and Z.
- ⌃⇧1 to ⌃⇧5 are Raycast hotkeys.
- ⌥1…9 are taken by this config: `space.select:N`, and `compact-spaces.space-1` to `.space-9` in `layout:compact`.
- ⇧ and an arrow, F2 and ⇧F2 are taken by this config and the Herdr defaults.
- ⇧⌥1…9, ⇧⌥\`, ⇧⌥↑ ⇧⌥↓, ⇧⌥← ⇧⌥→ and ⇧⌥[ ⇧⌥] are taken by this config. What each one costs a program in a terminal is in [key-costs.md](key-costs.md).

## Pairs with no cost

Each pair below is free on both keys, so it needs no deleted line and loses no function.

| Pattern                 | Letters                                          |
| ----------------------- | ------------------------------------------------ |
| ⌘ and ⌘⇧, same letter   | R, Z                                             |
| ⌥⌘ and ⌥⇧⌘, same letter | every letter except A, D, E, H, M, O, P, Q, T, Z |
| ⌥⌘ and ⌃⌘, same letter  | every letter except A, D, E, H, M, O, P, Q, T, Z |

Unlike cmux, Herdr has free ⌘ and ⌘⇧ pairs. They keep the ⇧ convention of Claude and Pi with two modifiers.

## Two-step chords

The Keys section of the Herdr `AGENTS.md` shows no chord syntax. Each key name in `keys.json` is one keypress.

## Rules of thumb

- Give a pair of related actions the same letter with and without ⇧, as Claude and Pi have. Go to Pairs with no cost first.
- Put an app action in `global` only on a key that `terminal` does not use. Put a key that the program must get in `terminal`, as `send:<text>` or `terminal`.
- Before you take a free ⌘ key, look for an `s-` binding of that key in Doom, for example with `SPC h k`. Terminal Doom gets the free ⌘ keys as Super, and Doom keeps the `s-` keys of the macOS build of Emacs, such as `s-s` `save-buffer`, also when `dot_doom.d/config.org` does not bind them.
- Do not take ⌘[, ⌘] or ⌘\\: they are `agent.prev`, `agent.next` and `agent.select:1`, and the `compact-agents` keys in `layout:compact`.
- Delete the replaced default line first, then add the new line, then record the trade in [key-costs.md](key-costs.md).
- After `chezmoi apply`, check that `keys.error` does not exist and that the macOS menu bar shows the new key next to its command. The menu shows keys for string actions only.
