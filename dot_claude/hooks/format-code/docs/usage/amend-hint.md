# Amend hint

The hook formats the file in place and usually sends nothing to the model. The model sees the formatted file when it reads the file again. Its only output is the amend hint. For an agent, `command.ts` exits 0, also when it prints the hint.

## Write and commit in one command

A Bash call can write a file and commit it. Formatting the file after the call fixes the file, not the commit. The hook then sends the amend hint, which tells the model to fold the formatting into that commit. The hint names a file only when all of these conditions are true:

- The call is a Bash command that commits: `git`, optional global options such as `-C <dir>`, then `commit`.
- A formatter changed the file in this run. The hook compares the text before and after the run.
- The last commit changed the file: `git diff-tree --no-commit-id --name-only -r --root HEAD`.
- The last commit holds the text from before the run: `git cat-file --filters HEAD:./<file>`. So a refused commit gives no hint, and neither does a file that the command changed again after the commit.

The hint names the formatters and the files:

```text
oxfmt reformatted files after your commit, so the commit holds the unformatted version and the working tree is now dirty: <files>. Fold the formatting into that commit (amend, or a fixup commit if it is already pushed).
```

| Adapter           | How the hint reaches the model                                                                                                           |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Mod               | `context` on the result of the call                                                                                                      |
| `pi.ts`, `omp.ts` | A text block added after the content of the result. A pi codemode script that called `bash` gets the structured result, without the hint |
| `command.ts`      | `hookSpecificOutput.additionalContext` on stdout. `hookEventName` is the `hook_event_name` of the payload, or `PostToolUse`              |

In an agent session, `format-staged-files` formats the staged file before the commit. So the hint appears only when that hook skipped the file: a file with unstaged changes, a `git commit --no-verify`, or a computer where git has no `node`.

[Write and commit in one command](../internals/implementation.md#write-and-commit-in-one-command) gives the reasons for the design.
