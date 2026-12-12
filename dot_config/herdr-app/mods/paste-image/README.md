# paste-image

A Herdr mod that makes ⌘V paste a clipboard image as a file path, as cmux does:

| Key | Command             | Pastes                                        |
| --- | ------------------- | --------------------------------------------- |
| ⌘V  | `paste-image.paste` | the clipboard image as the path of a PNG file |

The palette lists it as Paste image as file path. Text and copied files paste as before, through `terminal.paste`.

## Why it exists

For a clipboard that holds only an image, such as a Shottr screenshot, Herdr sends Ctrl+V to the program, and the program must read the clipboard itself. An agent in the `coding-agent-sandbox` container runs on Linux and cannot read the macOS clipboard, so Claude Code there pasted nothing. cmux saves the image to a file and pastes its path. The container mounts the host temp folder (`$TMPDIR`) at the same path, so the agent can read that file.

## How it works

One copy of the mod runs in a kept, invisible window, as [focus-last](../focus-last/README.md) does. The ⌘V command in `keys.json` reaches that copy through `nextCommand()`:

1. When `read_from_clipboard()` returns text, the mod runs `terminal.paste` at once.
2. Otherwise it runs `clipboard-image.jxa` with `osascript -l JavaScript`. For a PNG or TIFF image with no text and no file URL, the script saves a PNG as `$TMPDIR/herdr-paste-<ms>.png`, and writes the clipboard again with the image and a file URL to that PNG.
3. The mod runs `terminal.paste`, which pastes the file URL as a path, like a dropped file. Herdr quotes the path when it holds a space. Claude Code and pi attach a pasted image path as an image, also on the host.

The image paste takes 0.3 s to 0.8 s, the start time of `osascript`. When the helper fails, Herdr sends Ctrl+V, as before. The clipboard history of Raycast records the rewritten clipboard as a new entry. The PNG files stay in `$TMPDIR` until macOS cleans that folder.

## Start or check

```sh
herdr-app do mod.open --name paste-image
herdr-app check ~/.config/herdr-app/mods/paste-image
```

Run `mod.open` once after the first install, or when ⌘V pastes nothing in the layout where the window runs. While the window is closed, ⌘V does nothing.
