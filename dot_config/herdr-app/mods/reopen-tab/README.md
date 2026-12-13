# reopen-tab

A Herdr mod, like Reopen Closed Tab in a browser:

| Key | Command             | Opens again                  |
| --- | ------------------- | ---------------------------- |
| ⌘⇧T | `reopen-tab.reopen` | the tab that you closed last |

Each press opens the next older closed tab, up to 20. The palette lists the command as Reopen closed tab.

## Why it exists

Herdr has no command to reopen a closed tab, and a closed tab ends its terminals. To get back a tab that you closed by mistake, you must open a new tab, go to its folder and start its program again, and for Claude also find the session ID.

## How it works

One copy of the mod runs in a kept, invisible window (no frame, in the top-left corner), as [focus-last](../focus-last/README.md) does. Herdr renders it when the spaces change, and a timer renders it every 2 seconds while macOS shows the Herdr window. Each render records, for each tab, its space, its position, its name (only if you named it), and the live folder and the running command of its first pane.

`reopen` runs `tab.new` with that folder, command and name, in the old space at the old position. If the space is closed, the tab opens in the shown space. The tab gets a new terminal: the scrollback and the program state do not come back, and a tab with a split gets only its first pane. A tab that only a machine going offline hid is not recorded as closed. The same is true for a tab whose only pane [pane-to-tab](../pane-to-tab/README.md) moved into another tab: its program still runs in that pane.

## What comes back

The running command is the foreground process that herdr-core reports for the terminal (`hc get <t> --json`, field `foreground`), with its `argv`.

| Running when you closed the tab                                                        | The reopened tab                                                         |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Nothing, a shell waits for input                                                       | a shell in the folder                                                    |
| A command that you typed, such as `nvim notes.md`                                      | fish with the command on the prompt; press Enter to run it               |
| Claude that you typed, or that a `tab.new` argv started                                | runs `command claude <its flags> --resume <session>`, without its task   |
| Pi that you typed                                                                      | runs `pi --continue`                                                     |
| A program that a key started (a `tab.new` argv in `keys.json`, such as `fish -C doom`) | starts that argv again; `fish -C 'claude ...'` gets `--resume <session>` |
| A `cas` or `cbx` agent with the label `coding-agent-sandbox.resume` (see below)        | runs the label, such as `cas resume claude <session> <project>`          |

A typed command goes on the prompt and does not run, so a `git push` or an `rm` does not run twice.

Herdr starts a `tab.new` argv through `fish -lic 'command $argv[2..]; exec $argv[1] -li' fish <argv>`. The program it starts gets no process group of its own, so the core reports that fish as the foreground.

Every 10 seconds the mod lists the process group with `ps -g` to see whether the program still runs. For each `claude` process in the group, the mod reads the session ID from `~/.claude/sessions/<pid>.json`. Claude deletes this file when it exits, so the mod reads it while the tab is open. For a tab on another machine, the mod reads both there, with `pgrep -g` and the Claude folder of that machine.

A Claude that started with a task, such as `claude "fix the test"`, comes back without it. The session already has the task, and it would run a second time.

Limits:

- Pi writes its process title over its `argv`, so its flags are lost, and no file maps a pi process to its session. `pi --continue` takes the newest session of the folder, which is another session when two pi ran there.
- A `cas` agent runs in the coding-agent-sandbox container, so the Mac sees only `just ...` and no session. `exec.sh` in the sandbox puts the resume command in the terminal label `coding-agent-sandbox.resume`, and the mod records it with the tab (docs/guides/agent-resume.md in that repository). The mod runs only a label that starts with `cas resume ` or `cbx resume `.
  - Claude, Codex and Pi get the label with their session ID after the first message. Oh My Pi gets it only for a resumed session, because `exec.sh` cannot read its session ID.
  - Without the label, a typed `cas` comes back with its `just ...` command on the prompt. A key-started one (⌘Y, ⌘J, ⌘U) runs `cas <agent> .` again at once. Both start a new session.
  - A stopped container keeps the label. When you then use the tab for another command, ⌘⇧T still runs the label.
  - A `cbx` agent runs in the sandbox of Docker Sandboxes, and gets its label in the same way, with a command that starts with `cbx resume `.
- A reopened tab on another machine needs fish there.
- The mod takes the last word of a Claude command as its task when the word has a space. A task of one word runs again.
- A tab closed within 2 seconds of a new command can come back with the command before it.
- While macOS does not show the Herdr window, Herdr does not render the mod (tested with a minimized window). A command that starts in that time is recorded within 2 seconds after the window shows again, and a tab that closes in that time comes back without it.

## Memory

The closed tabs live in memory. They are lost after a restart, after a layout switch, and after each `mod.open`.

## Start or check

```sh
herdr-app do mod.open --name reopen-tab
herdr-app check ~/.config/herdr-app/mods/reopen-tab
```

Run `mod.open` once after the first install, or when ⌘⇧T does nothing in the layout where the window runs. `herdr-app check` also runs a self-check of the closed-tab rules. `herdr-app status` lists the window under `overlays` as `reopen-tab`.
