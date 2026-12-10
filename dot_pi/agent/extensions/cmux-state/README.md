# cmux state

Publishes Pi lifecycle state to the file that `CMUX_PI_STATE_FILE` names. Without that variable, this extension registers no handlers. The sandbox removed its cmux bridge, so no launcher sets the variable now and the extension is inactive. It stays for the sandbox's sleep prevention, which will rename it.

| Pi event                             | State     |
| ------------------------------------ | --------- |
| `session_start`                      | `idle`    |
| `agent_start`                        | `running` |
| `agent_settled`, when `ctx.isIdle()` | `idle`    |
| `session_shutdown`                   | `closed`  |

This extension sends no prompts, tool data, credentials, or session IDs. It does not send notifications.

## Check

Run `just pi-check`, or `node dot_pi/agent/extensions/cmux-state/test/check.ts`.
