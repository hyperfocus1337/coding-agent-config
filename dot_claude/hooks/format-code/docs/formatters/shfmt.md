# shfmt in format-code

[`formatters/shfmt.ts`](../../formatters/shfmt.ts) formats the `.sh` and `.bash` files of a call with [shfmt](https://github.com/mvdan/sh). The [README](../../README.md) tells what the hook does for each formatter. This file gives what is different for shfmt.

## Style and .editorconfig

shfmt reads its style from `.editorconfig`, but only when the command gives no printer flag. Without an `.editorconfig`, shfmt indents with tabs. So the hook looks for an `.editorconfig` in the folder of the file and in each folder above it:

- **Found:** the hook runs `shfmt -l -w <file>`, and the `.editorconfig` sets the style. An `.editorconfig` with no shell settings gives the shfmt defaults, which indent with tabs.
- **Not found:** the hook adds `-i 2 -ci`: a 2-space indent, and an indent for each branch of a `case`. These are the flags of `just fmt` in this repo. With the defaults, shfmt changed 21 of the 23 shell files in this repo. With `-i 2 -ci`, it changed 8, and only in small ways, such as `(( rc > status ))` to `((rc > status))`.

A `~/.editorconfig` does not replace the fallback, because the devcontainer repositories are under `/workspaces`, outside `$HOME`.

## Settings

| Setting                                         | Effect                                                             |
| ----------------------------------------------- | ------------------------------------------------------------------ |
| `git config agent-hook.format-code.shfmt false` | Turns shfmt off in one repository, across sessions.                |
| `format-code.shfmt` in `AGENT_HOOKS_DISABLE`    | Turns shfmt off for the session. `/toggle-hook format-code.shfmt`. |
