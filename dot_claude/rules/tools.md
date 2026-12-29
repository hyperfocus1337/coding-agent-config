## Tools

**Scope:**

Which tool to use for search, code edits, documentation, and package work, and how to store a token.

**Search rules:**

- Text or a pattern: `rg`. Files by name: `fd`. Use these instead of the Grep and Glob tools.
- Code navigation: LSP, for definitions, references, symbols, and call hierarchy.

**Edit rules:**

- Before you rename a symbol or change a signature, run `findReferences` and fix every call site.
- After you write or edit code, check LSP diagnostics. Fix type errors and missing imports before you move on.
- A cloud session has no LSP tool. There, find references with `rg` or `ast-grep`, and check types with `pyright <path>` for Python and `tsc --noEmit` for TypeScript.

**Documentation rules:**

- Do not read a PDF or other binary document directly. Convert it with the `markitdown` skill, then read the Markdown.
- Do not run `markdownlint-cli2` or `rumdl` with their default rules on Markdown. The `lint-code` hook already checks each edited Markdown file, and the default rules report layout and style, such as MD013 line length, that oxfmt and the writing rules control.
- The scratchpad directory is the one the harness names for the session. If it names none, use `/tmp/agent-scratch`, and create it with `mkdir -p` before the first write. Other sessions share that directory, so name each file after its source. Use the scratchpad only for files that you alone read: the system deletes temporary files, so a file the user keeps goes next to its source. Before you finish, move a result with lasting value, such as research or a script to use again, into the repository, for example to `docs/research/`.

**Package and CLI rules:**

- Use `pnpm` for Node package work, never `npm` or `yarn`. The `enforce-cli-tools` hook blocks both, so reaching for them costs a turn.
- Git worktrees: `wt`, not `git worktree add` or `git worktree remove`. Its hooks keep ignored files, such as `.env`, from being lost. Never pass `--no-hooks` unless the user agrees to lose those files.
- Prefer these preinstalled tools over slower equivalents:
  - YAML: `yq`
  - CSV: `mlr`, `csvkit`
  - HTTP requests: `http`
  - Pipelines: `sponge`, `ts`

**Token rules:**

- When you add a token or other credential to `.env`, put a comment on the line above it with the service and the name that the credential has there, so that the user can find it to change or revoke it: `# Cloudflare API token: example-photos`.
