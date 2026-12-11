# Terminals in the devcontainer

What a program in the coding-agent-sandbox devcontainer can do with Herdr, and what it cannot do. Checked with `hc` 0.1.23 on 2026-12-10.

## Two parts of Herdr

| Part       | CLI         | Runs on                         | Does                                                      |
| ---------- | ----------- | ------------------------------- | --------------------------------------------------------- |
| Herdr app  | `herdr-app` | the Mac only                    | windows, spaces, tabs, layouts and mods                   |
| herdr-core | `hc`        | the Mac, and each added machine | terminals that stay alive, with their programs and labels |

The Herdr app adds the container as a machine with `hc machine add --via 'docker exec -i -u agent <container> sh -c' --install`. This installs `hc` in the container (`~/.local/bin/herdr-core`, with `hc` as a link) and starts a second core there. coding-agent-sandbox sets `~/.config/herdr-core/config.toml` in the container, so new terminals of that core start fish.

In the chezmoi source directory, with the recipes of `dot_config/herdr-app/justfile`, `just herdr-sandbox-rm` removes the machine from the list and `just herdr-sandbox-add` adds it again. The terminals of the container core stay alive between the two.

## What a program in the container can do

A program in the container, such as an agent that `cas` started, talks to the core of the container:

| Command                               | Result                                                        |
| ------------------------------------- | ------------------------------------------------------------- |
| `hc run --bg --name ping --cwd <dir>` | starts fish in a new terminal `ping`; add a program to run it |
| `hc ls --table`                       | lists the live terminals of the container core                |
| `hc get ping`                         | shows one terminal: `state`, `foreground` program, folder     |
| `hc send ping "echo pong"`            | pastes the text and presses Enter                             |
| `hc read --lines 0 ping`              | prints the visible screen                                     |
| `hc kill ping`                        | ends the program of the terminal                              |

A terminal started outside an `hc` terminal has no parent, so it stays open until `hc kill`. A `cas` agent runs through `docker exec` from a host tab, not in a terminal of the container core, so `$HC_TERMINAL_ID` is empty there. A terminal started from an `hc` terminal ends with its parent, unless `hc run` gets `--outlive-parent`.

## What it cannot do

A program in the container cannot open a Herdr tab. The container has no `herdr-app` and no access to the Herdr socket of the Mac, and only the Herdr app opens a tab (`tab.new`). So `hc run` in the container starts a terminal that is live in the container core, but no tab shows it. `hc get <name>` reports `"state":"live"` for it.

The container core knows no other machines (`hc machine ls` lists none), so `hc run --on` does not reach the Mac either.

## See a container terminal in Herdr

1. Open a tab in a space on the container machine: ⌘T in such a space, or "new space on <machine>" in the picker (⌘P).
2. In that tab, run `hc attach ping`. A bare `hc` lists the terminals and attaches to the one you pick. `--observe` only watches: it does not type or resize.
3. Press Ctrl+\\ to detach. The terminal stays live.

## Access to the host core

A process in the container can read and type into the host terminal that started a terminal in the container, but it cannot set its labels. See the "Security" section of `docs/guides/agent-resume.md` in coding-agent-sandbox.
