# Shared source files of the Herdr mods

This folder holds the code that more than one mod uses. It belongs to no mod and to no layout. chezmoi does not apply it: `.chezmoiignore` names `.config/herdr-app/lib`.

Herdr gives each mod only its own folder, so a mod cannot import a file from here. A mod that uses a file has a one-line template, such as `mods/focus-last/tabs.js.tmpl`:

```text
{{- include "dot_config/herdr-app/lib/tabs.js" -}}
```

chezmoi writes the copy `tabs.js` into that mod from the template, and the mod imports `./tabs.js`. [../mods/README.md](../mods/README.md#shared-code) lists the files and the mods that get each one.

## Rules

- Edit a file here only, not its copy in `~/.config/herdr-app/mods/`. Then apply, and run `herdr-app check` for each mod that gets a copy.
- To use a file in one more mod, add its template to that mod.
- Move a file here when a second mod needs it. A file that one mod uses stays in that mod.
- A file here imports only from Herdr (`herdr`, `gpui-kit`, `gpui-base`) and from this folder. `tabs-ui.js` imports `./tabs.js`, so a mod that gets it needs both templates.
