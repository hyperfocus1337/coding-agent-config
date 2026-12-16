---
paths:
  - "dot_config/herdr-app/keys.json"
  - "dot_config/herdr-app/mods/**"
---

### Herdr keys

`dot_config/herdr-app/keys.json` binds every key, also the keys of the mods. A key change is done when each document that copies it shows the new state. A new, renamed or removed command of a mod is a key change too.

Every key:

- `dot_config/herdr-app/README.md`: the Keys table.
- `dot_config/herdr-app/docs/key-costs.md`: one row for each key that `keys.json` adds or changes, with what it costs in Herdr, macOS, Emacs and Doom.
- `dot_config/herdr-app/docs/free-keys.md`: the lists of free and taken keys.
- `dot_config/herdr-app/docs/cheatsheet.md`: one row per key, under the mod that gives it. Write the current state only, with no dates and no former keys. `cheatsheets/terminal/herdr.md` in the notebook repository is a symlink to this file, so do not edit it there.

A key of a mod command (`<mod>.<command>`), in addition:

- `dot_config/herdr-app/mods/README.md`: the Keys column of the mod.
- `dot_config/herdr-app/mods/<mod>/README.md`: the key table of the mod.
- `dot_config/herdr-app/mods/<mod>/main.js`: the header comment, when it names the key.

Check before you report: every key of `keys.json` has a row in the cheatsheet, and every key in the cheatsheet is in `keys.json`.
