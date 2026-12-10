# pi extensions

Extensions are TypeScript modules pi loads at startup, through jiti, with no build step. Each extension is one directory here holding `index.ts`, a README for the person using it, `docs/implementation.md` for the person changing it, and `test/check.ts`. chezmoi renders this directory to `~/.pi/agent/extensions/`, a path pi scans on its own, so `settings.json` does not name it. The `.md` files stay in the repository: `.chezmoiignore` keeps them out of `$HOME`.

| Extension                                          | Reads                                                       | Summary                                                                                                                                                                                           |
| -------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`claude-commands`](claude-commands/README.md)     | `~/.claude/commands`                                        | Registers every command file as a slash command named by its path, `/git:commit:single`, and expands arguments and `` !`cmd` `` spans the way Claude Code does.                                   |
| [`claude-rules`](claude-rules/README.md)           | `~/.claude/rules`                                           | Puts unscoped rules in the system prompt and sends a rule with `paths:` once per session after a file tool touches a matching file.                                                               |
| [`claude-project`](claude-project/README.md)       | `<cwd>/.claude`                                             | Resolves project approval once and announces the approved directory to resource extensions.                                                                                                       |
| [`claude-skills`](claude-skills/README.md)         | `<cwd>/.claude/skills`                                      | Supplies approved local skills to pi's native skill loader.                                                                                                                                       |
| [`codemode-only`](codemode-only/README.md)         | The `--codemode-only` invocation flag                       | Exposes only native codemode to the model; keeps callable tools and permissions unchanged.                                                                                                        |
| [`codex-usage`](codex-usage/README.md)             | Pi's OpenAI and Codex OAuth authentication                  | Publishes 5-hour and weekly plan quota-used percentages for active `openai` or `openai-codex` models. Verifies the OpenAI app registration using companion Codex authentication.                  |
| [`agent-state`](agent-state/README.md)             | `AGENT_EXEC_ID`                                             | Publishes working and idle state and the session id for the coding-agent-sandbox launcher, which holds the Mac awake and keeps the resume command for Herdr. Sends no tool data or notifications. |
| [`extension-manager`](extension-manager/README.md) | Pi resource discovery and native settings                   | Adds `/extensions` to list, enable, disable, or toggle extensions through settings and reload.                                                                                                    |
| [`expand-paste`](expand-paste/README.md)           | Terminal text paste                                         | Expands a collapsed paste when the same text is pasted again without an intervening key. Preserves other editor extensions.                                                                       |
| [`file-search`](file-search/README.md)             | Current Git repository and optional user-configured folders | Extends unqualified `@filename` completion beyond the working folder and inserts relative repository paths. No additional folders are configured by default.                                      |
| [`prompt-jump`](prompt-jump/README.md)             | `Cmd+Up` / `Cmd+Down`                                       | Moves to the start or end of the whole prompt without replacing other editor extensions.                                                                                                          |
| [`session-name`](session-name/README.md)           | The first turn and the current model                        | Names an unnamed session once, after its first turn. Pi puts the name in the terminal title, which the Herdr app shows as the tab name. A `/name` always wins.                                    |
| [`slash-usage`](slash-usage/README.md)             | Local command-only submission history                       | Puts the most-used commands first on bare `/`, with last use as the tie-breaker. Typed searches and argument completion keep native behavior.                                                     |
| [`task-timer`](task-timer/README.md)               | Pi activity lifecycle                                       | Shows a live task timer and the final duration after completion, cancellation, or failure.                                                                                                        |
| [`tool-overview`](tool-overview/README.md)         | Tool batches and the current model                          | Shows live, collapsible batch overviews with counts and timing. Adds one result-based summary request per completed batch in interactive mode.                                                    |
| [`tools-collapse`](tools-collapse/README.md)       | Pi's built-in and codemode renderers                        | Hides successful previews without replacing tools. Keeps native errors, expanded views, and codemode call rows. Replaces `compact-bash`.                                                          |

The Claude resource extensions, together with the `skills` setting and the `AGENTS.md` symlink documented in [`../README.md`](../README.md), make pi read the user-scope configuration in [`dot_claude/`](../../../dot_claude/README.md), so one copy serves both agents. [`docs/agents/pi.md`](../../../docs/agents/pi.md) is the overview. `tools-collapse` changes pi's own display and carries no Claude Code behaviour.

## Shared conventions

**The behaviour it replaces is the contract.** `claude-commands` and `claude-rules` each reproduce a documented Claude Code behaviour; `tools-collapse` wraps Pi's renderers without replacing tools. Each README names what it does not carry over and why, and the header comment of `index.ts` states the same list in short form.

**User and project Claude resources.** The extensions retain user resources and load approved `.claude/commands`, `.claude/rules`, and `.claude/skills` from the session working directory. `claude-project` owns approval and announces the approved directory over the event bus. Commands, rules, and skills each have their own consumer extension and can be enabled independently. They do not search ancestor directories.

**No dependency.** Frontmatter parsing, glob matching, and argument splitting use the standard library. `claude-rules` imports `parseFile` from `claude-commands`, so the two share one frontmatter parser.

**One runnable check per extension.** `test/check.ts` holds assert-based checks that plain `node` runs, with no test framework. The last group of each runs against what is installed, `~/.claude` or the pi package, so a command, a rule, or a pi internal that drifts fails there first. Tests can keep pure logic in a separate module or use `PI_PACKAGE` to load installed Pi's extension loader and native renderers, as `tools-collapse` does.

## Checks

```
just pi-check
```

runs [`scripts/check/pi/check.sh`](../../../scripts/check/pi/check.sh): `tsc --strict` over every `*/index.ts` against the types of the installed pi package, of `pi-tui` beside it, and of the `@types/node` that [`scripts/check/hooks/package.json`](../../../scripts/check/hooks/package.json) pins, then every `*/test/check.ts` with `node`, with `PI_PACKAGE` set to the installed package. [`package.sh`](../../../scripts/check/pi/package.sh) beside it finds that package from the resolved `pi` binary and from the global install roots, for this check and for `just hooks-check`; `PI_PACKAGE=<directory that holds dist/index.d.ts>` skips the search. Run it after an edit here and after `just chezmoi`. `/reload` in a running pi picks up an edit; `pi -p "hi" </dev/null` starts a headless session for a probe extension, and stdin must be closed or `session_start` never fires.

## Adding an extension

Create `<name>/index.ts` exporting a default function that takes the `ExtensionAPI`, add `<name>/README.md` and `<name>/test/check.ts`, and add a row to the table above. `check.sh` picks up both files by glob.
