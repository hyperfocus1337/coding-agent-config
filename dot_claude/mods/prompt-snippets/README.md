# Prompt Snippets

Mix-and-match single-purpose prompt rules that are prepended or appended to
your next message when you send it. Unlike skills, each snippet is a tiny,
standalone instruction: toggle exactly the ones you want per message.

A Claude Code port of the Pi `prompt-snippets` extension. It is a Claude Code
mod (a hooks module), so it rewrites the text you send, as Pi does.

## Install

`enabledPlugins` in [`modify_private_settings.json.tmpl`](../../modify_private_settings.json.tmpl) lists this plugin, so Claude Code installs it at the next start. To install it by hand:

```bash
claude plugin install prompt-snippets@local-mods --scope user
```

Then start a new session, or run `/reload-plugins`.

## Usage

Press `ctrl+\` to open the menu in the band directly above the prompt. The keyboard moves into it at once. The `ctrl+\` and j/k bindings come from [`modify_keybindings.json`](../../modify_keybindings.json); the other keys are Claude Code's defaults:

| Key                                   | What it does                                                                                      |
| ------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `ctrl+\`                              | Open the menu from the prompt. In the menu, close it and discard the toggles made since it opened |
| j / k (or down / up, tab / shift+tab) | Move between snippets. The cursor wraps from the last snippet to the first                        |
| space (or x)                          | Toggle the snippet under the cursor. The menu stays open                                          |
| enter                                 | Apply the toggles, close the menu, and hand the keyboard back to the prompt                       |
| p                                     | Preview the snippet under the cursor (name, placement, order, file, body)                         |
| esc                                   | Hand the keyboard back to the prompt; the menu stays open, `ctrl+\` re-enters it                  |

`/snippets` opens or closes the menu as well.

- Toggles take effect only when you press enter. `ctrl+\` and `/snippets` discard them and keep the selection from before the menu opened.
- If you send a message while the menu is open, the menu closes and only the selection that enter confirmed is applied.
- The hint line under the prompt ends with `· ctrl+\ snippets`. While snippets are on, it names them: `· ctrl+\ snippets: Lean · Push`.
- Outside the terminal, such as in Claude Desktop, `ctrl+\` has no binding. There the hint line has no key name: it shows nothing while no snippet is on, and `· snippets: Lean · Push` while some are. `/snippets` opens the menu there.
- When you send a message, the active snippet bodies are merged into its text:
  prepend group (sorted by `order`), then your text, then append group (sorted
  by `order`), separated by blank lines. Sending also closes the menu.
- Toggles reset to all off after each send and at session start. A slash
  command is sent untouched and keeps the toggles for your next message.

## Differences from upstream

- Upstream binds ctrl+e and draws a `ctrl+e snippets` row above the prompt, which the focus lands on. This copy binds `ctrl+\`, so ctrl+e keeps "move to end of line", and Raycast keeps the Option keys.
- This copy draws nothing above the prompt while the menu is closed. The hint line under the prompt names the key instead. A `ui.key` hook opens the menu when `ctrl+\` is pressed at the prompt, before Claude Code moves the focus into the band.
- Upstream 1.1.0 keeps a hidden focus target in the closed band, and removes it for 300 ms after a close so that the band releases the keyboard. This copy has neither: its closed band has no element that can take the focus.

The menu keys follow upstream 1.1.0 (commit `8978338`): draft toggles that enter applies, space or x to toggle, a cursor that wraps, and hidden `toggle`, `preview` and `close` buttons.

## Snippet files

Snippets live in `snippets/` in this plugin, one markdown file each, with
frontmatter:

```markdown
---
name: Concise
description: Keep answers short and to the point
placement: prepend
order: 10
---

Keep your response concise. Skip preamble and unnecessary explanation.
```

| Field         | Required | Notes                                                                                                                 |
| ------------- | -------- | --------------------------------------------------------------------------------------------------------------------- |
| `name`        | no       | Display name; defaults to the filename without `.md`                                                                  |
| `description` | no       | Shown next to the name in the menu                                                                                    |
| `placement`   | no       | `prepend` or `append` (default: `append`)                                                                             |
| `order`       | no       | Number; sorts snippets within their group, in the menu and in the applied text (default: `9999`, ties broken by name) |

The folder is re-read every time the menu opens and every time a message is
sent, so edits to a plugin read from a local folder take effect immediately.

## Developing

```
claude --plugin-dir plugins/prompt-snippets   # hot-reloads on save
claude plugin validate plugins/prompt-snippets
claude plugin test plugins/prompt-snippets
```
