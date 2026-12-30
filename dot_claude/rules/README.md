# Claude rules

| Rule                       | What it governs                                                                                                                                                                                                                                          |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`writing.md`](writing.md) | Prose in ASD-STE100 Simplified Technical English, plus formatting: no hard wrapping, no em dashes, sentence-case headings. Requests for user input end the response in a `**Your input:**` blockquote. No attribution lines in commits or pull requests. |
| [`tools.md`](tools.md)     | Which tool to reach for: `rg`/`fd` over Grep/Glob, LSP for navigation, markitdown for binary documents, no default-rule Markdown lint, the scratchpad, and `pnpm`.                                                                                       |
| [`code.md`](code.md)       | How much to build: only what the task asks for, reuse before new code, and code that reads like the surrounding code.                                                                                                                                    |
| [`secrets.md`](secrets.md) | Tokens in local files such as `.env` and `terraform.tfvars`: the name, permissions, and management link go in comments above each one, or in `.env.schema` if the project has one. Commands get secrets through `varlock run`.                           |

All four are unscoped, so they load at session start. Together with `CLAUDE.md` they are about 1,350 words, which is the budget the principles below defend. A scoped rule costs nothing until Claude reads a file that matches one of its globs, so scope any rule that only a few directories need.

Claude Code discovers every `*.md` file in this directory on its own. Do not import them from `CLAUDE.md` with `@`. An `@` import loads the file unconditionally and bypasses its `paths:` frontmatter, which defeats the scoping.

The frontmatter decides when a rule loads:

- No `paths:` field: the rule loads at session start, like `CLAUDE.md`.
- A `paths:` list of globs: the rule loads when Claude reads a file that matches one of them.

## Key principles

**State the decision, not the detail**: A rule names the choice the agent must take and stops there. Leave out anything the agent can read off a tool schema, a `--help` output, or a skill it already has. `rules/tools.md` says to navigate code with LSP; it does not list the LSP methods.

**Rules vs skills**: Rules load automatically. Use them for standing instructions that always apply: tool preferences, coding conventions, naming rules. For a multi-step procedure that does not need to sit in context, write a skill instead. A skill loads when you invoke it or when Claude judges it relevant to the prompt.

**Keep CLAUDE.md thin**: `CLAUDE.md` holds its heading and only an instruction that fits no rule topic, such as who the user is or how to answer. A topic instruction goes in a rule file. `CLAUDE.md` does not list or link to the rules: Claude Code and pi load them on their own, and chezmoi inlines unscoped rules into Codex's `~/.codex/AGENTS.md` and omp's `~/.omp/agent/RULES.md`, so a link only makes a model read a rule a second time.

**What to scope**: Path scoping fits a rule about how to edit a file type. A TypeScript style guide has no reason to load when you edit a shell script.

**What not to scope**: Path scoping fits badly for a rule about how to act during a session. A gated rule loads only after a matching file enters context, so it arrives too late for the decisions these rules govern: which search tool to run, which documentation to fetch before generating code, how to word a commit message. Leave that kind of rule unscoped and pay the tokens.

**Link only to paths that exist at runtime**: A rule runs in whatever repository the agent is working in. Link to `~/.claude/`, never to this repository's `docs/`, which `.chezmoiignore` keeps out of `$HOME`.

## Provenance

`code.md` condenses the [ponytail plugin](https://github.com/DietrichGebert/ponytail)'s `SessionStart` instructions, about 40 directives across 5,252 characters, into the judgement calls that change the default behaviour of the model. For comments, it follows the surrounding code instead of a fixed rule. The plugin is not installed; this rule carries the behaviour.

It renames the upstream `ponytail:` marker to `shortcut:`, which `hooks/format-code/sweep.ts` and `hooks/enforce-cli-tools/core.ts` use to mark a deliberate shortcut with a known ceiling. `docs/research/context/instruction-load.md` covers which parts of a directive set are safe to drop and which conditions must survive.

## Sources

- [Claude Code memory docs, path-scoped rules](https://code.claude.com/docs/en/memory)
- [Claude Code directory docs, scope rules to directories with paths](https://code.claude.com/docs/en/claude-directory)
