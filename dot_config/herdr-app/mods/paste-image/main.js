// Cmd+V that pastes a clipboard image as a file path, as cmux does. Herdr sends Ctrl+V for an image
// alone, and an agent in a container cannot read the macOS clipboard. The container mounts the
// host temp folder at the same path, so a saved PNG there is readable. A kept, frameless window
// copy (props.listener) takes the command; a copy opened with mod.open only starts that window.
import { View, div } from "gpui-kit";
import { exec, appHome, run, props, openOverlay, closeOverlay, nextCommand, checking } from "herdr";

export default class PasteImage extends View {
  init(_p, cx) {
    const p = props() ?? {};
    if (!p.listener) {
      if (checking()) return;
      openOverlay({
        mod: "paste-image",
        props: { listener: true },
        kind: "window",
        key: "paste-image",
        keep: true,
        frame: "none",
        at: { x: 0, y: 0 },
      });
      if (p.overlay) closeOverlay(p.overlay);
      return;
    }
    const helper = appHome() + "/mods/paste-image/clipboard-image.jxa";
    cx.spawn(async (cx) => {
      for (;;) {
        if ((await nextCommand()) === "paste") {
          // Text and copied files need no helper: osascript costs 0.3 s to 0.8 s.
          // shortcut: also runs for a terminal on another Herdr machine, where the path does not
          // exist; skip it there if machines get added (hc machine ls lists none).
          if (cx.read_from_clipboard() === undefined) {
            await exec("osascript", ["-l", "JavaScript", helper]).catch(() => null);
          }
          // With the file URL added, terminal.paste pastes the quoted path like a dropped file.
          run("terminal.paste");
        }
        cx.notify();
      }
    });
  }

  render() {
    return div();
  }
}
