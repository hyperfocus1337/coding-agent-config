# Session name

Gives an unnamed Pi session a 2 to 5 word name after its first completed turn. Pi writes the name to the session file and shows it in the `/resume` picker. The extension sets the terminal title to the name alone, without the `π - ` prefix or folder suffix. Unnamed sessions use the folder name.

The Herdr app uses the terminal title as the tab name, so each Pi tab shows what its session is about. The title travels as terminal output, so this also works for Pi in the devcontainer through `docker exec`.

The name comes from one request to the current model, with the first two user messages and the last four messages, each cut to 240 characters. The request has no tools and no agent loop, and uses the account of the session. Naming happens once per session:

- A session that already has a name, from `/name`, `--name`, or an earlier run, sends no request.
- A `/name` while the request runs wins over the generated name.
- A failed request or an unusable reply retries after the next turn, at most 3 attempts per session.
- Only the terminal UI sends a request. Print mode (`pi -p`), JSON mode, and RPC mode send none.

Run `/name <text>` to change the name later. This extension does not rename a session when its topic changes.

## Check

```bash
just pi-check
```

See [implementation details](docs/implementation.md).
