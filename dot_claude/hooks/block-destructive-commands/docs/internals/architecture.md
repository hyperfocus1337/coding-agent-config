# block-destructive-commands architecture

This folder holds the pi and omp adapter, a shell wrapper for Claude Code and Codex, and the Freehand adapter. Each adapter checks the standard hook toggles before it runs dcg.

## Adapters

| Agent       | Adapter                                                                                          | Loaded by                                                                                          |
| ----------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Claude Code | [`guard.sh --ask`](../../guard.sh), `PreToolUse` on `Bash\|PowerShell\|Monitor`, the first entry | `hooks` in `dot_claude/modify_private_settings.json.tmpl`                                          |
| Codex       | [`guard.sh`](../../guard.sh), the first `PreToolUse` handler on `Bash`                           | `dot_codex/modify_hooks.json`                                                                      |
| pi and omp  | [`pi.ts`](../../pi.ts): `tool_call` on bash returns `{ block, reason }`                          | `extensions` in `dot_pi/agent/modify_settings.json` and `dot_omp/private_agent/private_config.yml` |
| Freehand    | [`freehand.ts`](../../freehand.ts): `pre_bash` exits 2 with the reason on stderr                 | `hooks.pre_bash` in `private_dot_freehand/modify_config.json`                                      |

## pi and omp

`pi.ts` runs `dcg hook` in the session directory and sends a `Bash` tool payload through stdin. This selects the POSIX dialect, uses the live hook approval flow, and returns the denial reason, rule ID, and a real `dcg allow-once <code>` command. `dcg test` is a diagnostic interface: its denial output does not provide an approval code. The adapter preserves the hook's permission reason and adds structured rule and approval details if they are missing from that reason.

In pi, enter `!dcg allow-once <actual-code> --yes` in the conversation to approve one run, then let the agent retry the unchanged command in the original directory. The `!` command is a user shell action, not an agent tool call. A conversational approval or a confirmation dialog alone does not register a dcg exception. No extra terminal or custom approval UI is needed.

omp loads the same `pi.ts`, not the extension that `dcg install --omp` writes. That generated file holds the absolute path of the binary, which is different on the host and in the devcontainer, and it changes with each dcg release. Two consequences:

- `dcg doctor` reports the omp extension as missing.
- A local PTY call in omp (`pty: true`) through a cmd or PowerShell shell is checked as POSIX. The generated extension maps that shell to its own dialect.

## Freehand

`freehand.ts` reads the `pre_bash` event from stdin and runs `dcg hook` in the session directory, through the same `core.ts` and `io.ts` as `pi.ts`. Freehand gives the model the first 1000 characters of the reason. The full dcg reason is longer, and the `dcg allow-once` code is at its end. So `freehand.ts` sends only the `Reason:` line, the rule ID, the `dcg allow-once` command, and the approval hint.

A Freehand hook can only block, so a retry shows no prompt. To approve one run, run `dcg allow-once <actual-code>` in a terminal in the same environment, then let the agent retry the unchanged command.

## Files

| File                                   | Role                                                                             |
| -------------------------------------- | -------------------------------------------------------------------------------- |
| [`core.ts`](../../core.ts)             | Turns the dcg exit code and JSON into a block reason, and records retries.       |
| [`io.ts`](../../io.ts)                 | Sends a Bash hook payload to `~/.local/bin/dcg`, with a 5 s timeout.             |
| [`guard.sh`](../../guard.sh)           | Checks toggles and passes the original payload to dcg for Claude Code and Codex. |
| [`pi.ts`](../../pi.ts)                 | The pi and omp extension.                                                        |
| [`freehand.ts`](../../freehand.ts)     | The Freehand `pre_bash` hook, with a reason of less than 1000 characters.        |
| [`test/check.ts`](../../test/check.ts) | The self-check.                                                                  |
