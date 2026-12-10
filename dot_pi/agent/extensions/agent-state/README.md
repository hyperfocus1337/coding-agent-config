# Agent state

Publishes what Pi does for the coding-agent-sandbox launcher, `scripts/agents/exec.sh` in that repository. The launcher holds the Mac awake while Pi works, and in Herdr it keeps the command that gets back into the session for a reopened tab. The launcher marks each session with `AGENT_EXEC_ID`. Without that variable, as on the Mac or in a terminal that the launcher did not start, this extension registers no handlers.

The extension writes two files in `/tmp/agent-state/`:

| Pi event                             | `<AGENT_EXEC_ID>.state` | `<AGENT_EXEC_ID>.session`                    |
| ------------------------------------ | ----------------------- | -------------------------------------------- |
| `session_start`                      | `idle`                  | the session id, only for `resume` and `fork` |
| `agent_start`                        | `working`               | the session id                               |
| `agent_settled`, when `ctx.isIdle()` | `idle`                  |                                              |
| `session_shutdown`                   | removed                 | removed                                      |

This extension sends no prompts, tool data, titles, or credentials. It does not send notifications.

## Check

Run `just pi-check`, or `node dot_pi/agent/extensions/agent-state/test/check.ts`.
