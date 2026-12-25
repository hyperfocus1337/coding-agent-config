# compact-agents

A clone of the shipped Herdr `agents` mod (Herdr 0.1.18), made with `mod.clone`. The `agents` and `agents-top` blocks of `../../layouts/compact.json` use it.

## Why it exists

In the Priority view and for pinned agents, the shipped mod shows each agent on one line as `space · title`. The space name can use up to 120 px, and the time and status use the end of the row, so in a 268 px sidebar the session title gets about 50 px and you cannot read it.

## What a row shows

A row with a title has two lines: the space name, and under it the session title in smaller dim text across the full row width. The time and the status stay at the right. The tooltip shows the full title when it is still too long. A row without a title, and every row in the "Grouped by space" view, keeps the one-line row of the shipped mod.

A sidebar narrower than 160 px shows slim rows: the tabs take the place of the Agents title, a row shows no time and no pin, and the session title is cut with `…` also when Wrap is on. A sidebar narrower than 120 px shows the rail, where the shipped mod shows it under 160 px. [compact-spaces](../compact-spaces/README.md#what-a-row-shows) uses the same two widths.

In the rail, each agent is a cell in the middle of the rail, in line with the space numbers: the program icon, the number of the agent and its status. The tooltip shows the space name and the session title. The shipped mod puts the number and the status at the right edge and shows no icon.

## Sidebar tabs

While the sidebar tabs of [compact-spaces](../compact-spaces/README.md#sidebar-tabs) are on, the header shows the same tabs, and the list shows only the agents of the spaces in the shown tab. `tabs.js` and `tabs-ui.js` are copies of the files in `../../lib/`: chezmoi writes them from `tabs.js.tmpl` and `tabs-ui.js.tmpl`, because a mod cannot import a file from outside its folder. Edit the files in `lib/` only.

## Agent keys

| Key           | Command                                | Goes to                                  |
| ------------- | -------------------------------------- | ---------------------------------------- |
| ⌘] ⌥⌘] ⌥⇧↓    | `compact-agents.next`                  | the agent below in the list; wraps       |
| ⌘[ ⌥⌘[ ⌥⇧↑    | `compact-agents.prev`                  | the agent above in the list; wraps       |
| ⌘\\ and ⌥⌘1…8 | `compact-agents.agent-1` to `.agent-8` | agent 1 to 8 of the list; ⌘\\ is agent 1 |
| ⌥⌘9           | `compact-agents.agent-last`            | the last agent of the list               |

The keys stay in the shown sidebar tab. Herdr's own `agent.next`, `agent.prev` and `agent.select` do not: the mod gives Herdr the agents of the shown tab with `setAgentOrder`, and Herdr puts every other agent after them, so the key after the last agent of the tab shows another sidebar tab. `keys.js` has the rules, and `herdr-app check` runs its self-check.

`next` and `prev` step from the agent in the focused pane, or from the agent that showed last when that pane holds no agent. A kept sub-agent that has no row of its own comes after the rows, and ⌥⌘9 does not go to it. The keys have no switch for every sidebar tab, because the list shows one tab. To go to an agent of another tab, use `` ⌥⌘` `` of [focus-last](../focus-last/README.md) or ⌘I of [jump-attention](../jump-attention/README.md): each has a switch.

The keys are in the `layout:compact` section of `../../keys.json`. Herdr sends a mod command only to a copy that shows, so a kept, invisible window copy of the mod (no frame, in the top-left corner) takes the commands, also Toggle agent title wrap. Thus the keys also work while the sidebar is hidden (⌘B), with the order of the list when it showed last. The `agents` block opens that window at each start, so it needs no `mod.open`.

In another layout, the same keys run Herdr's own commands from the `global` section: the agent commands, and `space.prev` and `space.next` for ⌥⌘[ ⌥⌘]. The `layout:compact` section wins over `global`, so in this layout ⌥⌘[ ⌥⌘] do not go to the previous or next space: use ⇧↑ ⇧↓ of [compact-spaces](../compact-spaces/README.md).

## Agent spinners

A working agent shows a spinner. To show a dot in the working colour instead, the same size as the dot of a done agent, turn off Agent spinners in Settings > Look, in the card of the `compact` layout (the `agent_spinners` option of `../../layouts/compact.json`). The switch also replaces the spinners of [compact-tabs](../compact-tabs/README.md), of a folded folder in [compact-spaces](../compact-spaces/README.md), and of the Go to… list in [picker-extras](../picker-extras/README.md).

## Agents above spaces

To put the agents list above the spaces list, turn on Agents above spaces in Settings > Look, in the card of the `compact` layout (the `agents_first` option of `../../layouts/compact.json`). A layout option can show and hide a block, but it cannot move one. Thus the layout has a second block for this mod, `agents-top`, above the `spaces` block, and the switch shows that block and hides `agents`.

The `agents-top` block gives the mod the prop `top`. With it, the mod draws its line below the list, not above, and makes its header as high as the Spaces header. Each block keeps its own height, and its own folded groups until the next start. Herdr starts the second copy when the switch shows it for the first time.

## Wrap long titles

To see the whole title, turn on wrapping. The title then wraps onto more lines and is not cut off. Herdr keeps the choice in the shared key `agents.wrap`, also after a restart. There are two ways to turn it on or off:

- Click the clock icon at the top right of the panel, and choose Wrap long titles.
- Run Toggle agent title wrap (`compact-agents.toggle-wrap`) from the command palette. A toast shows the new state.

## Check and upgrade

```sh
herdr-app check ~/.config/herdr-app/mods/compact-agents
```

Herdr does not update a clone. After a Herdr upgrade, compare `cloned_from.version` in `mod.json` with the shipped `agents` mod and copy its changes by hand. The change from the shipped mod is the `twoLine` row in `main.js`.
