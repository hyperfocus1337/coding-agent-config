# compact-agents

A clone of the shipped Herdr `agents` mod (Herdr 0.1.18), made with `mod.clone`. The `agents` block of `../../layouts/compact.json` uses it.

## Why it exists

In the Priority view and for pinned agents, the shipped mod shows each agent on one line as `space · title`. The space name can use up to 120 px, and the time and status use the end of the row, so in a 268 px sidebar the session title gets about 50 px and you cannot read it.

## What a row shows

A row with a title has two lines: the space name, and under it the session title in smaller dim text across the full row width. The time and the status stay at the right. The tooltip shows the full title when it is still too long. A row without a title, and every row in the "Grouped by space" view, keeps the one-line row of the shipped mod.

## Sidebar tabs

While the sidebar tabs of [compact-spaces](../compact-spaces/README.md#sidebar-tabs) are on, the header shows the same tabs, and the list shows only the agents of the spaces in the shown tab. `tabs.js` and `tabs-ui.js` are copies of the compact-spaces files: chezmoi writes them from `tabs.js.tmpl` and `tabs-ui.js.tmpl`, because a mod cannot import a file from another mod. Edit the compact-spaces files only.

## Agent spinners

A working agent shows a spinner. To show a dot in the working colour instead, the same size as the dot of a done agent, turn off Agent spinners in Settings > Look, in the card of the `compact` layout (the `agent_spinners` option of `../../layouts/compact.json`). The switch also replaces the spinners of [compact-tabs](../compact-tabs/README.md), of a folded folder in [compact-spaces](../compact-spaces/README.md), and of the Go to… list in [picker-extras](../picker-extras/README.md).

## Wrap long titles

To see the whole title, turn on wrapping. The title then wraps onto more lines and is not cut off. Herdr keeps the choice in the shared key `agents.wrap`, also after a restart. There are two ways to turn it on or off:

- Click the clock icon at the top right of the panel, and choose Wrap long titles.
- Run Toggle Agent Title Wrap (`compact-agents.toggle-wrap`) from the command palette. A toast shows the new state.

## Check and upgrade

```sh
herdr-app check ~/.config/herdr-app/mods/compact-agents
```

Herdr does not update a clone. After a Herdr upgrade, compare `cloned_from.version` in `mod.json` with the shipped `agents` mod and copy its changes by hand. The change from the shipped mod is the `twoLine` row in `main.js`.
