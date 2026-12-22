---
paths:
  - "dot_config/herdr-app/keys.json"
  - "dot_config/rex/**"
---

### Rex keys

`dot_config/rex/init.lua` copies the Herdr keys to the Rex terminal app, but only where they make sense there. Rex shows its tabs in a vertical list and has one pane history. It has no sidebar tabs, agents list or layouts.

After a change to a key in `dot_config/herdr-app/keys.json`, decide what Rex does with that key:

- Rex has an action with the same purpose: bind the key in `init.lua`. When the Rex default already does it, add no line.
- Rex has no such action, or its default for the key is more useful: add no line, and remove the line that copied the former Herdr key.

After each change to the Rex keys, or a Herdr key that you leave out, update `dot_config/rex/README.md`:

- Keys: the keys that `init.lua` binds, and the Rex defaults that match Herdr.
- Terminal keys: a `send_text` key. Its text is the same as in `~/.config/ghostty/config`.
- What the rebindings cost: the Rex default or the terminal key that the binding takes.
- Not ported: the Herdr key that has no line, with the reason.

Check before you report, on the host. `rex` is not on the PATH, and the README gives its folder:

1. `rex config check dot_config/rex/init.lua` reports no error.
2. Each action name in `init.lua` is in the output of `rex -C <client> actions`, or `init.lua` defines it. `rex config check` does not find a misspelled name.
3. After the apply, `rex config reload` loads the file, and `rex keymap` lists the new keys.
