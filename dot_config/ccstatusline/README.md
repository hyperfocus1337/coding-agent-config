# ccstatusline configuration

[ccstatusline](https://github.com/sirmalloc/ccstatusline) renders the Claude Code status line. The `statusLine` block in [`dot_claude/modify_private_settings.json.tmpl`](../../dot_claude/modify_private_settings.json.tmpl) runs it as `npx -y ccstatusline@latest` every 10 seconds. Claude Code sends the session context, such as the working directory, the model, and the git state, to it on stdin. Node must be on `$PATH`.

[`settings.json.tmpl`](settings.json.tmpl) sets the widgets, the colours, and the order. chezmoi installs it at `~/.config/ccstatusline/settings.json`. The file is a chezmoi template: in a sandbox of Docker Sandboxes, where `SANDBOX_VM_ID` is set, the first line starts with `sbx` in black on yellow. It shows three lines:

1. The working directory, the git branch, and the git changes.
2. The git origin and worktree, the prompt cache timer, and the model.
3. The context bar, the session usage, and the weekly usage.

## Change the layout

Run `npx ccstatusline@latest` with no flags to open the TUI. The TUI writes your choices to `~/.config/ccstatusline/settings.json`, and the status line shows them at the next refresh. Copy your changes into the template by hand, else the next apply overwrites them: `chezmoi re-add` skips a template.

## Font

The separators are Powerline glyphs, so the terminal must use a Powerline-patched font, such as `Meslo LG M for Powerline`. The [Powerline fonts](https://github.com/powerline/fonts) repository has them.

## Cloud sessions

A cloud session (`CLAUDE_CODE_REMOTE=true`) has no status line. chezmoi leaves out the `statusLine` block and this directory. See [`templates/bootstrap/docs/implementation.md`](../../templates/bootstrap/docs/implementation.md).
