# Messages

## What the model sees

A Write or an Edit has already run when the hook starts, so the hook cannot undo it. In these docs, the hook _blocks_ when it gives alerts to the model. Each alert is one line: `path:line:column:rule:message`.

Each agent gets the alerts in the way that it allows:

- **Claude Code:** the mod adds the alerts to the `context` of the result, after the line `Prose lint errors in the paragraphs that differ from git HEAD, or in the whole file when it has no committed version. An earlier call or another session can have made the change. Fix them:`.
- **pi and omp:** the extension appends the alerts to the result content, after `The call ran and its files are written.` and the same line, and marks the result as an error.
- **Codex:** `command.ts` writes only the alerts, without that line, to stderr and exits 2. A `PostToolUse` hook reaches the model only with exit code 2.

`command.ts` uses these exit codes:

- **0:** no alert, or the hook skipped the file. It prints nothing.
- **1:** a message for you on stderr, or a payload that is not valid JSON. It does not block.
- **2:** the alerts on stderr. They reach the model.

## What you see

Some messages are for you and not for the model, because they are not about text that the model can fix (see [`docs/hooks/decisions.md`](../../../../../docs/hooks/decisions.md#messages-for-the-user-go-to-a-notification)). The model does not get them:

- `lint-prose: blocked on before in this session, so not again:`, followed by the alerts that this session already reported.
- `lint-prose: Vale failed, so the prose was not checked:`, followed by the output of Vale.
- `lint-prose: <path> is missing, so the prose was not checked.`, when the Vale config is missing. It tells you to run `just chezmoi`.

| Agent       | Where the message goes                                                                                                              |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Claude Code | `$.ui.notify`: a native notification titled `lint-prose`, through your `preferredNotifChannel`. It does not show in the transcript. |
| pi and omp  | `ctx.ui.notify` with the level `warning`, on the screen of the session                                                              |
| Codex       | stderr with exit code 1, which does not block                                                                                       |

## Once per session

Each alert goes to the model once per session. After that, the same rule on the same paragraph text goes to you only, so a later edit to the same file does not report that paragraph again.

An edit that leaves the paragraph too long reports it again. For a section that is too long, that is an edit to its heading line, or in HTML an edit anywhere in the section. In HTML, an edit to other text on the same line also reports it again. [`docs/internals/implementation.md`](../internals/implementation.md#once-per-session) gives the details.
