# Messages

A clean command produces no output. A block gives the model this message, here for `npm i` in `/path/to/repo`:

```text
Blocked: `npm` is not allowed here, use `pnpm` instead.
  suggested: pnpm i

Allow it anyway with one of:
  * add "npm" to /path/to/repo/.agent-allow-cli-tools (persistent, per-repo),
    and keep it out of git: echo '.agent-allow-*' >> "$(git -C "/path/to/repo" rev-parse --path-format=absolute --git-path info/exclude)"
  * the user starts the agent with AGENT_ALLOW_CLI_TOOLS=npm (one session, colon-separated);
    a prefix on the command has no effect
```

The `suggested` line swaps the first whole-word match of the banned tool for the replacement, so the model can retry in one turn. A multi-line command gets no suggestion, because the model already has it.

Each adapter sends the message in its own way:

- **Claude Code:** the mod returns `{ deny: <message> }`.
- **pi and omp:** `pi.ts` returns `{ block: true, reason: <message> }`.
- **Codex:** `command.ts` writes the message to stderr and exits 2.

`command.ts` uses these exit codes:

- `0`: the call runs. No output.
- `1`: the payload is not valid JSON. The call runs, because only exit code 2 blocks.
- `2`: the call is blocked. The message is on stderr.

A clean command costs zero tokens, and a block costs about 135 tokens for the message. See [`docs/internals/research.md`](../internals/research.md) for the cost per call and why the hook blocks and does not rewrite the command.
