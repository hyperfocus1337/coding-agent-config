# typescript6-lsp

Starts `typescript-language-server` for Claude Code and gives it a TypeScript 6 to fall back to. It has no hooks module: the plugin is one `lspServers` entry in [`plugin.json.tmpl`](dot_claude-plugin/plugin.json.tmpl), for the same 8 extensions as the official `typescript-lsp` plugin.

It replaces `typescript-lsp@claude-plugins-official`. `typescript-language-server` needs `tsserver.js`, and TypeScript 7 does not ship that file. So the official plugin starts only in a project with its own `typescript` 6 or older.

## How it works

- [`../../lsp/typescript/package.json`](../../lsp/typescript/package.json) pins `typescript-language-server` and `typescript` 6. chezmoi runs `pnpm install` in `~/.claude/lsp/typescript` when the lockfile changes, see [`run_onchange_after_10-install-typescript-lsp.sh.tmpl`](../../../.chezmoiscripts/run_onchange_after_10-install-typescript-lsp.sh.tmpl).
- `plugin.json` is a chezmoi template, because `command` and `tsserver.fallbackPath` must be absolute paths, and the home directory differs between the host and the devcontainer.
- `tsserver.fallbackPath` applies only when the project has no usable `typescript`: a project with `typescript` 6 or older keeps its own version. A project with TypeScript 7, or with none, gets the pinned TypeScript 6.

## What you get

Tested on Claude Code 2.1.341, in a project with `typescript` 7.0.2, one with 6.0.3, and one with none:

- **The `LSP` tool:** hover, definitions, references, symbols, and call hierarchy.
- **Diagnostics after an edit:** the type errors of the edited file, with no tool call.

## Limits

- In a TypeScript 7 project, a TypeScript 6 server does the checks. Where the two versions disagree, the diagnostics differ from `tsc --noEmit`. The [`type-check-code`](../../hooks/type-check-code/README.md) hook runs the real `tsc` when the agent stops.
- `tsc --lsp`, the language server of TypeScript 7, is not an option yet. It gives diagnostics only when the client asks (`textDocument/diagnostic`), and Claude Code 2.1.341 does not ask: it waits for `textDocument/publishDiagnostics`.
- The machine needs Node and `pnpm`. Without `pnpm`, the chezmoi script prints a warning and the server does not start.

## Install

`enabledPlugins` in [`modify_private_settings.json.tmpl`](../../modify_private_settings.json.tmpl) lists this plugin, so Claude Code installs it at the next start. To install it by hand:

```bash
claude plugin install typescript6-lsp@local-mods --scope user
```

## Remove when

Claude Code asks for diagnostics with `textDocument/diagnostic`, or `typescript-language-server` supports TypeScript 7. Then use `tsc --lsp --stdio` or the official plugin, and delete `dot_claude/lsp/typescript` and the chezmoi script.
