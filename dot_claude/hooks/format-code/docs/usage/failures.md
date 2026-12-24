# Failure behavior

The hook fails open: it never blocks a call and never marks a result as an error. A formatter changes the layout of working code, and must not reject an edit. Each of these failures leaves the file as it is, with no message:

- The formatter is not on `PATH`.
- The file does not parse. `terraform fmt`, ruff, gofmt, and oxfmt exit 2, and shfmt exits 1. oxfmt still formats the other files of its run.
- The program cannot start, for example because the list of files is too long for one command. The other formatters still run.
- Emacs cannot save an `.org` file, for example a read-only one. It still aligns the other files of its run.
- A run takes more than its limit, and the hook stops it. A process that the formatter started can run on. Codex stops `command.ts` after 30 s, the `timeout` of its entry. For `format-staged-files`, `command.ts` then exits 1, so that the commit does not take a file that is written in part.
- git fails, for example outside a repository or with no `HEAD`. The sweep then finds no files from that list.

The hook drops the stderr of the formatters, so a parse error does not show as hook output.

[`lint-code`](../../../lint-code/README.md) reports the parse error to the model: tflint for a `.tf` file, shellcheck for a shell file, `ruff check` for a `.py` file, and oxlint or the YAML linters for their files. `go vet` of [`type-check-code`](../../../type-check-code/README.md) reports it for a `.go` file. Nothing reports a parse error in a `.tfvars` file.

When an adapter throws an error, each agent does a different thing:

| Adapter           | On a failure                                                                                      |
| ----------------- | ------------------------------------------------------------------------------------------------- |
| Mod               | Claude Code skips a hook that throws, and the result stands.                                      |
| `pi.ts`, `omp.ts` | The handler catches the error and returns nothing.                                                |
| `command.ts`      | Node exits 1, which Codex shows as a failed hook and does not block. A missing formatter exits 0. |

With no `node`, the Codex entry exits 0 and the hook does not run. Then the `SessionStart` check of Codex shows you a warning.
