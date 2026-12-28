# Terminals in the sandbox

What a program in the sandbox of Docker Sandboxes (`coding-agent-sandbox`) can do with Herdr, and what it cannot do. The commands of the table below and `hc machine ls` were checked there with `hc` 0.1.23 on 2026-12-28.

## Two parts of Herdr

| Part       | CLI         | Runs on                         | Does                                                      |
| ---------- | ----------- | ------------------------------- | --------------------------------------------------------- |
| Herdr app  | `herdr-app` | the Mac only                    | windows, spaces, tabs, layouts and mods                   |
| herdr-core | `hc`        | the Mac, and each added machine | terminals that stay alive, with their programs and labels |

`just sbx herdr-add` in coding-agent-sandbox adds the sandbox as the machine `sbx`, and `hc machine rm sbx` removes it. The sandbox has its own core and its own `hc` (`~/.local/bin/herdr-core`, with `hc` as a link). `just sbx seed` there copies `~/.config/herdr-core/config.toml` to the sandbox, so new terminals of that core start fish.

For another sandbox, use `just herdr-sbx-add <name>` and `just herdr-sbx-rm <name>` in this repository. The page `docs/sandboxes/connections.md` in coding-agent-sandbox has the details.

## What a program in the sandbox can do

A program in the sandbox, such as an agent that `cbx` started, talks to the core of the sandbox:

| Command                               | Result                                                        |
| ------------------------------------- | ------------------------------------------------------------- |
| `hc run --bg --name ping --cwd <dir>` | starts fish in a new terminal `ping`; add a program to run it |
| `hc ls --table`                       | lists the live terminals of the sandbox core                  |
| `hc get ping`                         | shows one terminal: `state`, `foreground` program, folder     |
| `hc send ping "echo pong"`            | pastes the text and presses Enter                             |
| `hc read --lines 0 ping`              | prints the visible screen                                     |
| `hc kill ping`                        | ends the program of the terminal                              |

A terminal started outside an `hc` terminal has no parent, so it stays open until `hc kill`. A `cbx` agent runs through `sbx exec` from a host tab, not in a terminal of the sandbox core, so `$HC_TERMINAL_ID` is empty there. A terminal started from an `hc` terminal ends with its parent, unless `hc run` gets `--outlive-parent`.

## What it cannot do

A program in the sandbox cannot open a Herdr tab. The sandbox has no `herdr-app` and no access to the Herdr socket of the Mac, and only the Herdr app opens a tab (`tab.new`). So `hc run` in the sandbox starts a terminal that is live in the sandbox core, but no tab shows it. `hc get <name>` reports `"state":"live"` for it.

The sandbox core knows no other machines (`hc machine ls` lists none), so `hc run --on` does not reach the Mac either.

## See a sandbox terminal in Herdr

1. Open a tab in a space on the sandbox machine: ⌘T in such a space, or "new space on <machine>" in the picker (⌘P).
2. In that tab, run `hc attach ping`. A bare `hc` lists the terminals and attaches to the one you pick. `--observe` only watches: it does not type or resize.
3. Press Ctrl+\\ to detach. The terminal stays live.

## Access to the host core

The connection of the machine `sbx` gives the programs in the sandbox access to the host core. What it permits was checked in the former devcontainer only: a process there could read and type into the host terminal that started its terminal, and it could not set the labels of that terminal. See the "Security" section of `docs/guides/agent-resume.md` in coding-agent-sandbox.
