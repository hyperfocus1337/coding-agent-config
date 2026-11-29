# Herdr instances

A second Herdr app, `~/Applications/Herdr-work.app`, runs beside the normal `/Applications/Herdr.app`. It has a blue icon, its own app folder `~/.config/herdr-app-work` and its own herdr-core session `work`. The script [`run_onchange_after_herdr-profiles.sh.tmpl`](../../../.chezmoiscripts/run_onchange_after_herdr-profiles.sh.tmpl) builds it and sets up its folder.

## How it works

Herdr has no profiles. Two environment variables select what an app uses:

| Variable         | Selects                                                                     |
| ---------------- | --------------------------------------------------------------------------- |
| `HERDR_APP_HOME` | The app folder: settings, keys, layouts, mods and the window socket.        |
| `HC_SESSION`     | The herdr-core session. Spaces and terminals live in the core, not the app. |

With only its own app folder, a second window shows the same spaces as the first, because Herdr labels each terminal with its space in the core. So each instance needs both variables.

The script makes an APFS clone of `Herdr.app` for each line in its `profiles` list. The clone gets the bundle id `dev.herdr.app.<name>`, an icon tinted by [`app-icon-tint`](../../fish/functions/app-icon-tint.fish), and both variables in `LSEnvironment` in its `Info.plist`. The Dock, AltTab and Raycast list the clone as a separate app, so it has its own icon and its own Raycast hotkey. The edits break the Developer ID signature, so the script signs the clone again ad hoc, with the same entitlements and hardened runtime.

## What each instance keeps

| Item                                               | Shared with normal Herdr | How                                                   |
| -------------------------------------------------- | ------------------------ | ----------------------------------------------------- |
| The chezmoi mods in `mods/`                        | Yes                      | A link per mod folder to `~/.config/herdr-app/mods`.  |
| `keys.json`                                        | Yes                      | A link to `~/.config/herdr-app/keys.json`.            |
| `layouts/`                                         | No                       | A copy, because Herdr writes the layout files itself. |
| Settings: look, alerts, updates, theme, zoom       | No                       | `settings.json` in each folder.                       |
| Spaces, tabs, terminals                            | No                       | A separate core session.                              |
| Window state, mod state, shipped mods, cloned mods | No                       | Herdr writes them in each folder.                     |

A mod edit reaches both instances at once. A layout edit in chezmoi reaches the work instance at the next `chezmoi apply`. That run also writes the chezmoi layouts over the work copies, so a change to `compact.json` made in the work window is lost, as `chezmoi apply` does for the personal copy. Herdr writes its other layouts, such as `main`, in each folder itself, and the script does not touch them.

## When the script runs

chezmoi runs the script again when a file in `layouts/`, the list of mod folders, or the Herdr version changes. Each run links the mods and `keys.json` again, copies the layouts, and removes a link to a mod that left chezmoi. It builds the app again only when the Herdr version or the colour differs from `~/Applications/Herdr-<name>.app.source`, because a rebuild replaces the bundle of a running instance.

After a Herdr update, run `chezmoi apply`. Until then, the clone keeps the old version. Update Herdr from the normal app: the clone has an ad hoc signature, and the effect of the Herdr updater on it is not known.

## Rules

- Change keys in `dot_config/herdr-app/keys.json`, then run `chezmoi apply`. A key change made in a window can change the keys of both instances, or replace the link with a normal file (see [Open points](#open-points)).
- Start an instance from the Dock or Raycast. A start with `open` from a terminal gives the app that terminal's whole environment, and the core that the app starts keeps that environment, also across restarts and updates.
- In a work terminal, `hc` and `herdr-app` reach the work core and window, because the terminals get both variables.
- macOS asks again for camera, microphone and automation access, because each clone has its own bundle id.

## Add an instance

1. Add a line with a name and a hex colour to `profiles` in the script, for example `"acme 98be65"`.
2. Run `chezmoi apply`.
3. Start the new app from the Dock or Raycast, then switch it to the `compact` layout and open the kept window mods:

```sh
export HERDR_APP_HOME=~/.config/herdr-app-acme
herdr-app do layout.switch --name compact
for mod in focus-last reopen-tab move-space jump-attention paste-image; do herdr-app do mod.open --name "$mod"; done
```

4. Give the app a hotkey in Raycast Settings, Extensions, Applications. Raycast drops Cmd+W, Cmd+P, Cmd+K and Cmd+Esc without a message, so check that the hotkey is saved.

## Problems

| Symptom                                                  | Cause                                              | Fix                                                                                                                                          |
| -------------------------------------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Work tabs open zsh, or have variables of another program | The app was started with `open` from a terminal    | Quit the app, run `HC_SESSION=work hc server stop` (this ends its terminals), start it from the Dock.                                        |
| A key change in chezmoi does not reach the work instance | `keys.json` in the work folder is no longer a link | `stat -f %HT ~/.config/herdr-app-work/keys.json` prints `Regular File` or nothing; delete the file if there is one and run the script again. |
| A mod edit does not show in the work window              | Herdr may not see changes through a link           | Restart the window, or run `herdr-app do mod.open --name <mod>` with its `HERDR_APP_HOME`.                                                   |
| `herdr-app` changes the wrong window                     | `HERDR_APP_HOME` is not set in that shell          | Set it, or run the command in a terminal of that instance.                                                                                   |

## Open points

- The Herdr reset key `ctrl-alt-shift-escape` renames `keys.json` to `keys.json.reset-<time>`. In the personal window, it renames the real file, so both instances use the Herdr default keys until `chezmoi apply` writes the file again. In the work window, it renames only the link, so run the script again (see [Run a script again](../../../.chezmoiscripts/.README.md#run-a-script-again)).
- A key change made in a window can write `keys.json` in place, which changes the keys of both instances and the chezmoi target, or write a new file over the link. This is not tested, because the test writes the live keys.
- Herdr may watch only the real path of a mod folder, so an edit through a link may not reload the mod in the work window at once. This is not tested.
- "Open in Herdr" in Emacs ([`agent-changed-files-open.el`](../../../dot_doom.d/packages/agent-changed-files/agent-changed-files-open.el)) runs `herdr-app` and `hc` without `HERDR_APP_HOME` and `HC_SESSION`, and starts the app with `open -a Herdr`. So it finds and opens agent sessions in the personal instance only, also for a work project.
