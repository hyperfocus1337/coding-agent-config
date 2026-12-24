# Implementation notes

Why the hook is built the way it is, and what Vale counts in each format. [README.md](../../README.md) describes the behavior for a user of the hook. This file is for a person who changes the hook. [`architecture.md`](architecture.md) gives the adapters, the steps of a run, and the files. To add a rule, see the [`styles` README](../../../../../dot_config/vale/styles/README.md).

The format behavior below was run on Vale 3.23.0, not reasoned about: Markdown, Org, and HTML on 2026-09-27, and plain text on 2026-10-04.

On 2026-10-19 the hook moved from `hook.sh` to TypeScript: a Claude Code mod, a pi and omp extension, and a `command.ts` for Codex. The logic and the cases stayed the same.

Where this file says that the hook blocks, the mod adds `context`, `pi.ts` marks the result as an error, and `command.ts` exits 2 ([messages](../usage/messages.md#what-the-model-sees)). Where it says exit 1, the mod and `pi.ts` send a notification ([messages](../usage/messages.md#what-you-see)).

## Why a separate hook

The paragraph check started as a `.md` branch in [`lint-code`](../../../lint-code/README.md). It moved here for these reasons:

1. **Prose and code need different scopes.** A code linter reports on the whole file. A prose rule reports only on the paragraphs a git diff marks as changed. In `lint-code` that logic was prose-only state in a hook that is about code.
2. **Less complexity in each hook.** `lint-code` keeps one linter per extension and no diff logic. This hook has one input path per case and one linter.
3. **Room to grow.** More Vale rules come from [`technical-linting-rules.md`](../../../../../docs/research/linting/technical-linting-rules.md). Vale can also lint comments in code files, and a `.py` file in `lint-code` would then need two linters in one branch.
4. **Precedent.** `format-org-tables` was a separate hook for one concern, next to `format-oxfmt`, until both became formatters of [`format-code`](../../../format-code/README.md) on 2026-11-08.

The cost is a second copy of the payload read and the temp-file skip, about 10 lines.

## Rules

All rules live in [`dot_config/vale/styles/Writing/`](../../../../../dot_config/vale/styles/Writing/), so every lint-prose hook uses the same rules. Its [README](../../../../../dot_config/vale/styles/README.md) lists the rules and tells how to add one. `check.sh` runs Vale with `--no-global --config`, so a repository's own `.vale.ini` and the user's global Vale config are never read.

## What each format counts

Vale parses each format and applies the rule to its prose scopes only. Text outside those scopes has no sentences for the rule to count.

| Format   | Counted                                                       | Not counted                                        |
| -------- | ------------------------------------------------------------- | -------------------------------------------------- |
| Markdown | Paragraphs, list items, blockquotes                           | Frontmatter, headings, code spans, code blocks     |
| Org      | Paragraphs, list items, `#+begin_quote` blocks                | `#+` keyword lines, headings, `#+begin_src` blocks |
| HTML     | Text in `<p>`, `<li>`, `<div>`, `<blockquote>`, and `<title>` | Tags and attributes, `<script>`, `<pre>`           |
| Text     | Each block of lines between blank lines                       | Nothing                                            |

A `<title>` counts as a paragraph. A title with 6 sentences is not a real case, so no exclusion is configured for it.

Vale 3.23.0 hands AsciiDoc and reStructuredText to an external tool (`asciidoctor`, `rst2html`) and stops with exit 2 when that tool is missing, so the hook does not take `.adoc` or `.rst` files.

Plain text has no markup, so Vale cannot tell prose from a log. A log with one sentence per line gives an alert for the whole block. The hook only sees a `.txt` file that a Write, an Edit, or a shell command that names it changed, and expects prose in it. A list of data in a `.txt` file, such as one pattern per line, can also give an alert.

## Frontmatter

Vale stops with an error on Markdown frontmatter that is not valid YAML, such as the unquoted brackets of a command's `argument-hint: [a | b]`. So `check.sh` sends each file to Vale on stdin, with `--path` for the file name, and blanks the frontmatter lines first. Blank lines keep the line numbers right.

Org needs no such step. Vale read `#+title: A [b] {c}` without an error. The blanking only acts on a file whose first line is `---`, so it does not change Org or HTML files.

## Only the changed paragraphs

A `Write` or `Edit` that changes one paragraph of a file sends the whole file to Vale. An `Edit` does not send only its `new_string`, because then an edit that adds a 6th sentence to an existing paragraph would pass.

Before this filter, every old long paragraph in the file blocked each write again. The model read the same alerts on each write, about text it did not write. On a real `dot_doom.d/config.org` with uncommitted changes, the whole-file check gave 14 alerts, and the filter gave 0, because no change was in a long paragraph.

The filter reads `git diff -U0` for the file and collects the changed line numbers from the `+start,count` part of each hunk header. A hunk with a count of 0 is a deletion, and it marks the line before it, so a paragraph that lost a sentence still counts as changed.

The `git diff` has flags against an external diff program, a text conversion, a binary diff driver, colors, and context between hunks. Each of them, when the git config of the user sets it, hides the hunk headers or changes their line numbers. For a symlink, the hook asks git about its target, because git stores a symlink as a path.

Vale reports a paragraph alert at the first line of the paragraph. The hook keeps an alert when a changed line falls between that line and the next blank line.

A `SectionWords` alert is on the heading line of the section, and a heading with a blank line after it is a span of its own. So for a tracked file, the hook keeps the alert only when the heading line differs from `HEAD`. An edit that makes the text of a section too long does not report it, but a new or untracked file and `/prose-cleanup` do.

### What the hook compares against

| Case                                         | Compared against     |
| -------------------------------------------- | -------------------- |
| A tracked file                               | `HEAD`               |
| Outside git, an untracked file, first commit | Nothing: every alert |

The diff against `HEAD` also holds changes from before the session. Those are uncommitted work, so their alerts are still useful. The hook cannot tell which call or session made a change, so the line before the alerts (`HEADER` in `core.ts`) names `HEAD`. Until 2026-12-24 that line said that the call changed the paragraphs, and agents left alerts alone with the answer "paragraphs I did not change".

A tight list with no blank lines is one span, so a change to one item keeps the alerts of every long item in that list. The upgrade is to find item boundaries, and the trade-off has a `shortcut:` comment in `core.ts`.

The hook has no switch to report the whole file. For a session that cleans up old paragraphs, use the [`prose-cleanup`](../../../../skills/prose-cleanup/SKILL.md) skill, which runs `check.sh` without the filter.

## Once per session

The changed-paragraph filter still lets one alert block many times. A long paragraph with an uncommitted change blocks on each later edit to the same file, also an edit to another paragraph. When the hook still ran on Bash, `git add`, `git commit`, and `git log` each named the same file, and one long paragraph blocked 4 times in a row.

So each alert blocks once per session. After a block, the hook adds a line to `$TMPDIR/lint-prose-<session_id>` for each alert: a JSON array of the file path, the rule, and the paragraph text. When a later check finds an alert with that line in the record, the hook lists it under `lint-prose: blocked on before in this session` and sends it to the user only, not to the model.

The mod's `$.fs` has no append, so the hook reads the record and writes it back. Two calls at once in one session can then drop a line, and that alert blocks once more. When the write fails, such as in a `$TMPDIR` that is gone, the alerts still block.

The key holds the paragraph text, not the line number, for two reasons:

- An edit above the paragraph moves it to a new line. The text is the same, so the alert stays a repeat.
- An edit to the paragraph that leaves it too long changes the text. The alert is then new, and it blocks again.

A payload with no `session_id`, or one with characters outside `A-Z a-z 0-9 _ -`, has no record, so every alert blocks. The record stays in `$TMPDIR` until the system clears it.

### The record of an HTML page

An HTML page often has no blank line, so its paragraph would run to the end of the page, and each edit below an alert would make the alert new. So in HTML the hook splits the page at its block tags, such as `<p>`, or for a `SectionWords` alert at the headings and the `<section>` tags. The record holds the text of each block that has text on the line of the alert, without tags and white space, because a formatter wraps both again.

The hook does not search for the one block of the alert: the word rules always report column 1, and Vale counts no code. So blocks on the same line share their text, and an edit to one of them makes the alert of the other new. On a page of one line, that is each edit. A repeat is better than an alert that the model does not see.

The changed-paragraph filter does not use these blocks: in a tracked page without blank lines, a change below an old paragraph still reports that paragraph once.

## Shell calls

### History

The hook first ran on Bash until 2026-10-13. A Bash payload names no file, so the hook took the prose paths from the command text and kept the ones with an mtime under 120 seconds old. The command text also names files that the command only reads. In one session, 5 read-only commands such as `rg … config.org` and `sed -n 420p config.org` each blocked, because a parallel session had saved `config.org` in the last 2 minutes. An mtime cannot tell which process wrote the file.

From 2026-10-13 to 2026-11-03 the hook did not run on Bash, because the model was expected to write prose with `Write` or `Edit`. Auto mode of Claude Code broke that expectation: its system prompt tells the model that it can make small file changes with sed, heredocs, or short scripts. On 2026-11-03 a session added a clause to a 521-word Org paragraph through a `python3` heredoc, and the hook did not see the change.

### The log of track-session-changes

[`track-session-changes`](../../../track-session-changes/README.md) already takes a git snapshot of the work tree before each shell call, and logs the files that differ after it. A file that the command only reads does not differ, so it is not in the log. The hook reads the last 1000 lines of that log with `tail`, and takes no snapshot of its own.

The snapshot cannot tell which process wrote a file. During a long call, such as a test run, another session can save a prose file in the same repository. So the hook keeps only a file whose basename the command text names. In pi and omp the text is the JSON of the tool input, so an `eval` call counts with its code.

A file that the command reaches through a glob or a variable is not checked. To check it, run `/prose-cleanup` or `check.sh`.

### Hook order

The hook must read the log after `track-session-changes` writes it. Each agent gets this order in a different way:

| Agent       | Order                                                                                                                                                                                                                                                                                    |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude Code | The first folder of `CLAUDE_CODE_PLUGIN_DIRS` is the outermost mod, so its code after `next` runs last, see [the probe of 2026-11-01](../../../track-session-changes/docs/internals/implementation.md). `lint-prose` is first in the list. It takes the start time before `next`.        |
| pi and omp  | pi runs the `tool_result` handlers in the order of `extensions`, and each handler sees the result of the one before. `lint-prose` comes after `track-session-changes`. It takes the start time in its own `tool_call` handler.                                                           |
| Codex       | Codex runs the handlers of one event at the same time (`execute_handlers_with_metadata` in `codex-rs/hooks/src/engine/dispatcher.rs`). So one Bash entry runs `track-session-changes`, then `command.ts` with the time in ms from `node -p 'Date.now()'` before it, on the same payload. |

In Claude Code, this order also puts `lint-prose` outside the formatter mods. So the hook lints a Write or an Edit after the formatters change the file, on the text that is on disk. A call in a code mode `REPL` block is the exception: `format-code` formats its files at the end of the block, see [`code-mode.md`](../../../format-code/docs/internals/code-mode.md), so the hook lints the text before the format.

## Why it blocks

An `error` alert makes Vale exit 1, and the hook then exits 2. A `PostToolUse` hook reaches the model only when it exits 2. On exit 0 its output goes to the transcript, and the model never sees it.

[`lint-code`](../../../lint-code/docs/usage/correction.md) gives the full reason.

Vale exits 2 when it fails, for example on a rule it cannot load or on input it cannot parse. `check.sh` passes that code through, and the hook then exits 1 with `lint-prose: Vale failed` and Vale's error.

Exit 1 shows the message to the user and does not block. The error is not in the prose, so a block would tell the model to fix text that is correct.

When `vale` is on `PATH` but `~/.config/vale/scripts/check.sh` is missing, chezmoi did not deploy the Vale config on that machine. The hook then exits 1 with a message that names the missing file and tells you to run `just chezmoi`. It checks this only after it finds a prose file to lint, so other edits stay silent.

Before this change, a failure on `Write` or Bash exited 0 with no output, the same as a clean pass, and a failure on `Edit` blocked as an alert. The Vale team's [`vale-edit.sh`](https://github.com/vale-cli/agent-tools/blob/main/hooks/vale-edit.sh) has the same split between alerts and a failed run.

Blocking means each new rule must have few false positives. Test a rule against this repository's docs with `/prose-cleanup` or `check.sh` before you set it to `error`.
