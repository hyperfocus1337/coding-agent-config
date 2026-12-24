# Failure behavior

The hook fails open in every agent: a broken lint run never changes the result of the tool call.

| Failure                                            | What happens                                                                                                               |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `vale` is not on `PATH`, or `vale --version` fails | The hook checks nothing. You see nothing.                                                                                  |
| `~/.config/vale/scripts/check.sh` is missing       | You get a message that names the file. The model gets nothing.                                                             |
| Vale runs but fails, for example on a broken rule  | You get `lint-prose: Vale failed` and the output of Vale. The model gets nothing.                                          |
| Vale runs longer than 30 s                         | The hook stops waiting and checks nothing. You see nothing. Codex can stop the hook sooner, at the `timeout` of its entry. |
| The session record in `$TMPDIR` cannot be written  | The model still gets the alerts, and gets them again on the next change.                                                   |
| The mod throws                                     | Claude Code skips the mod hook, and the result stands.                                                                     |
| `pi.ts` throws                                     | `pi.ts` catches its own errors, and the result stands.                                                                     |
| `command.ts` gets a bad payload                    | `command.ts` exits 1. Only exit code 2 reaches the model, so the result stands.                                            |
