# Document paths: doc-refs

A comment often names a document as plain text, such as `See docs/setup.md#install`. When the document moves, no tool reports the old path. rumdl checks only Markdown links in Markdown files, and lychee takes only links and URLs from plain text. The Linux kernel has a script of its own for this, `scripts/documentation-file-ref-check`. So [`linters/doc-refs.ts`](../../linters/doc-refs.ts) finds the paths with `git grep`, and rumdl checks the headings.

## What it reports

The check reads every tracked and untracked file, also a file that did not change, because the file with the path is usually not the one that changed.

| Finding                             | Condition                                                                 |
| ----------------------------------- | ------------------------------------------------------------------------- |
| `the document was deleted or moved` | No file has the path, and git knows that the repository had this document |
| `the document has no such heading`  | The document exists, and no heading in it gives the `#anchor`             |

The entry points differ in the documents that they look for:

| Entry point                              | Deleted documents                 | Headings                           |
| ---------------------------------------- | --------------------------------- | ---------------------------------- |
| Stop hook, and `repository.ts --changed` | Deleted or moved since HEAD       | In documents that differ from HEAD |
| `repository.ts`, the full check          | Also each deletion in the history | In all documents                   |

A path starts at the repository root or at a folder above the file that names it, so a hook can name its own `docs/` folder.

rumdl gets the text of the document on stdin, with one link to each heading that a path names. So a comment in a code block does not count as a heading, and a heading that occurs again needs its `-1` suffix.

## Why only deleted documents

A trial on 2026-12-24 reported each path that does not exist. It gave about 50 findings in this repository, and almost all were correct text: a document of another repository, or test input. With the condition on the git history, three repositories gave 1 finding, and that one was a dead link.

## Turn it off

- **Repository:** `/toggle-hook --repo lint-code.doc-refs`, or set Git config `agent-hook.lint-code.doc-refs` to `false`. This also counts for the full check.
- **Session:** `AGENT_HOOKS_DISABLE=lint-code.doc-refs` at launch.
- **All sessions:** add `refs` to `CLAUDE_LINT_DISABLE`.

## Limits

- It finds only `.md` paths that start with `docs/`. It does not find `../docs/setup.md` or `tool/docs/setup.md`.
- It does not report a new path with a spelling mistake, because the repository never had that document.
- The stop hook does not find a path to a document whose deletion is already in a commit. The full check finds it.
- A git command that fails, or a missing rumdl, gives a coverage notice. The full check then fails.
- The stop hook does not check a repository in a temporary folder. The full check does.
- A shallow clone has only a part of the history, so the full check finds fewer paths there.
- A text that names a deleted document on purpose is also a finding.
