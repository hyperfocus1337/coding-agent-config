# Approve a command

## Fast approval

A confirmable denial first goes to the agent, with the full dcg reason and a hint: look for a safer command that reaches the same goal, and run the denied command again unchanged only if none exists. When the agent runs the same command in the same directory again in the same session, you get a prompt. A denial is confirmable when dcg returns a pack ID and the pack is not the guardrails pack. The guardrails pack protects dcg itself, for example against `dcg allowlist add`, so its denials always keep the `dcg allow-once` flow. The custom packs `local.agent_hook` and `local.git_hooks` are not guardrails packs, so a retry of a hook toggle write or of `git commit --no-verify` gives a prompt.

The agent must see the denial first, because the reason of a Claude Code `ask` goes to you and not to the agent. `retried()` in [`core.ts`](../../core.ts) records each first denial as a hash of the directory and command, in one file per session under `$TMPDIR/block-destructive-commands/`. After the first denial, each later run of the same command asks. If the state cannot be written, the hook keeps the denial.

A confirmation does not register a dcg exception: `dcg allow-once list` does not show it, and dcg does not get a spare code for the same command. The agent transcript records the call.

| Agent           | Prompt on the retry                                                                   | Shown when                                                       |
| --------------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Claude Code     | `guard.sh --ask` changes `deny` to `ask`, and Claude Code shows its permission prompt | `permission_mode` is `default`, `acceptEdits`, `plan`, or `auto` |
| pi, omp         | `pi.ts` shows a `ctx.ui.confirm` dialog with the command and the dcg reason           | `ctx.mode` is `tui`                                              |
| Codex, Freehand | None                                                                                  | Never                                                            |

In all other cases, the hook denies each run with the dcg reason, which holds the `dcg allow-once` code, and an approval hint: show the user the command, the reason, the rule ID, and the `dcg allow-once` command; the user runs it with `!` and `--yes`, or in a terminal without `--yes`; then retry the unchanged command. With `!`, dcg has no terminal for its confirmation and refuses the command without `--yes`. In a terminal, dcg shows the command and asks for confirmation. This hint replaces the dcg procedure that was in `rules/tools.md`, so the agent reads it only after a block.

In `auto` mode, a hook `ask` shows the prompt to you and the classifier does not answer it (tested on 2026-11-01). Claude Code keeps the denial in `bypassPermissions` and `dontAsk`, because nobody tested these modes. `dontAsk` never prompts, and the reason of an `ask` goes to you and not to the agent, so the agent would not get the `dcg allow-once` code.

pi and omp keep the denial in RPC mode because an RPC client can be a program that answers dialogs itself. The omp extension context has `ctx.mode` in omp 19.6.1, and had no such field in omp 18.14.1, where the denial stayed. Codex does not get `--ask`, because nobody tested how Codex handles a hook `ask`.
