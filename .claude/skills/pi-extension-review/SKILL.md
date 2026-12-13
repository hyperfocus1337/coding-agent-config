---
name: pi-extension-review
description: Review the pi extensions in dot_pi/agent/extensions/ and the pi adapters of the hooks in dot_claude/hooks/ against the extension guide, the API and the examples of the newest pi release, and write a report of the edits to make and of the extensions and workarounds to remove.
argument-hint: "[baseline version]"
allowed-tools: Bash(.claude/skills/pi-extension-review/scripts/facts.sh:*), Bash(git -C * diff *), Bash(git rev-parse:*), Bash(rg:*), Bash(fd:*)
disable-model-invocation: true
---

## Context

- Repository root: !`git rev-parse --show-toplevel`
- Argument: $ARGUMENTS

## Your task

Write a report of what the newest pi release asks of the units. A **unit** is one folder of `dot_pi/agent/extensions/`, or one `dot_claude/hooks/<hook>/pi.ts` with the name `hook-<hook>`. Only write files under `dot_pi/agent/docs/extension-reviews/`. The units, their tests and their documents stay as they are, because another session can edit them at the same time: put every fix in the report as a proposed edit.

pi ships three sources, and the script copies them to `$OUT/guide/`. They are the only sources for a finding.

| Source           | Files in `$OUT/guide/`                             | Gives                                                                                    |
| ---------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| The **guide**    | `docs/extensions.md`, `docs/tui.md`                | The rules for extension authors                                                          |
| The **API**      | `api/types.ts`, `api/index.ts`, `api/tui-index.ts` | The events, `pi` and `ctx`, and the exports of the two pi packages                       |
| The **examples** | `examples/extensions/`                             | How pi itself uses each part of the API: the guide makes them the reference to copy from |

Run the script from the repository root. `S` is short for `.claude/skills/pi-extension-review/scripts`, and `$OUT` is the folder `pi-extension-review-<YYYY-MM-DD>-<HHMM>` in the scratchpad directory. Use a new folder for each run, because the script does not remove the files of an earlier run. Neither is a shell variable: write both out in full in each command.

### 1. Collect

Run `S/facts.sh $OUT [baseline version]`. Its header comment lists the files it writes. It prints `summary.txt`: the newest release, the installed version, the baseline, the earlier review, the upstream clone, the two checks and one line per unit.

- If the script fails, report its output and stop.
- When the installed version is older than the newest release, each finding that needs the newest release says "after the update to <version>".

### 2. Read

Read these files in full before the first finding:

- `$OUT/guide/docs/extensions.md`, `$OUT/guide/docs/tui.md` and `$OUT/guide/api/types.ts`.
- `$OUT/changelog.md`.
- Every source file, README and `docs/` file of every extension. For a hook unit: `pi.ts`, and from the files that it imports the functions that it calls.
- `dot_pi/agent/extensions/README.md`, `docs/agents/pi.md` and the "pi and omp" section of `docs/hooks/platforms.md`.

Steps 3 and 4 search `$OUT/rules.diff`. A first review has a diff of some thousand lines, which you do not read in full.

### 3. Rules

A **rule** is a sentence of the guide, or a doc comment of the API, that tells an extension author what to do: each "must", "never", "do not", "should", "prefer" and "use X instead of Y", and each item of a list of practices or footguns.

- A rule applies to the units that use its part of the API. `api/<unit>.txt` lists the names that a unit uses.
- Give each rule one verdict per unit: follows, breaks (with file and line) or does not apply.
- When `rg -n -F '<some words of the rule>' $OUT/rules.diff` finds the rule on a `+` line, mark its findings "new since <baseline>".
- Done when every rule has a verdict for every unit. Only the breaks go in the report. Give the number of rules in the header.

### 4. API

Find what the release broke or changed under a unit.

- `check/extensions.txt` and `check/hooks.txt`, when the summary says FAILED: an error is a breakage when the name in it comes from a pi package. Each other error goes in "Not checked". Both checks read the installed pi. When the installed version is not the newest release, confirm each such error with `rg -n -w '<name>' $OUT/guide/api`: it is a breakage of the newest release only when the newest API also lacks the name or gives it another type. When the newest API accepts the unit, the installed pi is too old for it: put the error in "Not checked" with the installed version.
- `unknown/<unit>.txt`: each line is a name that the unit uses and that no API file of the newest release has. The name is removed, renamed or was never public. Find what replaced it in `changelog.md` and the guide.
- `changelog.md`: each entry under "Breaking Changes", "Removed" and "Changed" that names an event, a function, a field, a setting or a behavior that an extension can use. Search the units for the name: `rg -n -w '<name>' dot_pi/agent/extensions dot_claude/hooks -g '*.ts'`. A unit that needs the old behavior is a finding.
- Each different name in `api/*.txt`: search for its last part, without `event`, `import`, `pi.`, `ctx.` or `ctx.ui.`, because the API declares `registerCommand(`, not `pi.registerCommand(`: `rg -n -w '<last part>' $OUT/rules.diff`. A `-` or `+` line of an API file with the name shows a change of its type or its doc comment. Read the hunk, and say what changed for each unit that needs the old form.
- Each `@deprecated` name in `$OUT/guide/api/`: search the units for it.
- Done when each error, each line of `unknown/`, each such changelog entry, each name and each deprecated name has a verdict: finding, or not used by a unit.

### 5. Examples

Find where a unit differs from the practice of pi.

- When an example has the name or the purpose of a unit (`fd . $OUT/guide/examples/extensions -d 1`), read it in full and compare it with the unit.
- For each `event`, `pi.` and `ctx.` line of `api/<unit>.txt`: find the examples with `rg -l -F '<name>' $OUT/guide/examples/extensions`, and read the use of the name in one or two of them.
- A difference is a finding when the example handles a case that the unit misses (a mode without a UI, an abort signal, a shutdown, a replaced session, an error) or does with one API call what the unit does with its own code. Each other difference is style, and no finding.
- `changed.txt` lists the examples that pi changed since the baseline. For each `M` line of an example that uses a name of a unit, read `git -C <upstream clone> diff v<baseline> v<newest> -- packages/coding-agent/<path>`. Give each hunk a verdict: the unit has the old pattern (a finding), or does not apply.
- Done when each such line of each unit has a verdict (same as the example, finding, style or no example), and each hunk has one.

### 6. Remove

Find what pi now does itself. Each item gets one verdict: still needed, replaced in <version> (with what replaces it, and what the user loses), or wrong (the guide says something else: quote it).

- Each unit: compare what its README says it does with the "New Features" and "Added" entries of `changelog.md`, and with the documents that `changed.txt` lists. Read a listed document in `$OUT/guide/docs/` when its name fits the purpose of a unit. The verdict can be for one command or one part of a unit.
- Each workaround: each comment that names a limit of pi, and each cast that reaches a member outside the API. A `shortcut:` comment about another limit is no item.

```bash
rg -n -i "shortcut:|workaround|as unknown as|as any|pi [0-9.]* ?(does not|has no|cannot|never|only|keeps)" dot_pi/agent/extensions dot_claude/hooks/*/pi.ts -g '*.ts' -g '!**/test/**'
```

- Each sentence of a document that gives a fact of one pi version: `rg -n -i "\bpi [0-9]+\.[0-9]+" dot_pi docs/agents/pi.md docs/hooks/platforms.md dot_claude/hooks -g '*.md'`. The verdict is still true, or stale with the new fact.
- A proposed removal of a unit names every place it reaches: its folder, its row in `dot_pi/agent/extensions/README.md`, each other mention (`rg -n -F '<unit>' README.md docs dot_pi dot_claude .claude`), each unit that imports it, and one `.chezmoiremove` line for each file that chezmoi applied. A hook unit also has a line in `extensions` of `dot_pi/agent/modify_settings.json`.
- Done when every unit, every workaround and every such sentence has a verdict.

### 7. Earlier review

When the summary names an earlier review, read each of its entries with "Status: open". An entry that is still true goes into this report with "open since <version>". Count the others as closed in the header.

### 8. Verify

Check each finding before it goes into the report. Correct or drop a finding that fails a check.

- The old text of each proposed edit is in the file: `rg -F -n '<one line of the old text>' <file>`.
- Each quoted rule is in the guide, and each event, function or field that a proposed edit uses is in the API: `rg -F -n '<text>' $OUT/guide`.
- For "replaced in <version>", read the guide section or the code of the example and confirm that it covers the same case as the unit.

### 9. Write

Write `dot_pi/agent/docs/extension-reviews/<newest release>.md` with the template below. When the file exists, add `-2`, `-3` and so on to the name: the script takes the baseline of the next review from the newest name. `.chezmoiignore` keeps `dot_pi/agent/docs/` out of the home folder: the file in the repository is the only copy, so no apply follows.

- Report to the user in a few lines: the path of the report, the number of entries of each kind, and the most important proposed edit. Do not commit.

## Report template

````markdown
# pi extension review <newest release>

Reviewed on <YYYY-MM-DD>. pi <newest release> is the newest release, and <installed> is installed. The baseline is <baseline>, from <the earlier review, the release before the first unit or the argument>. <N> rules checked for <M> units. <C> entries of the earlier review are closed.

| Unit | Breakage | Rule | Example | Remove |
| ---- | -------- | ---- | ------- | ------ |

One row per unit with the number of entries of each kind, and one row for the shared documents.

## <unit>

One section per unit with a finding, breakage first. Each finding is a subsection:

### <what to change, in a few words>

- Kind: breakage, rule, example or remove
- Status: open, or open since <version>
- Source: the guide section with the quoted rule, the changelog release with its line, the name in `types.ts`, or the example file with its line. "New since <baseline>" when the baseline did not have it.

What the unit does, with file and line, and why that differs from the source. Then the proposed edit:

```ts
// old, <file>:<line>
<exact old text>
// new
<new text>
```

## Shared documents

The findings for `dot_pi/agent/extensions/README.md`, `docs/agents/pi.md` and `docs/hooks/platforms.md`, in the same form.

## No findings

One line per unit with no finding. Then one line per workaround that is still needed, with the reason.

## Not checked

What the review could not check, with the reason: a check that failed outside the pi API, a fetch that failed, a behavior that only a running pi shows.
````

Rules for the report:

- Give a removal of a file or a folder as a list item with the path, not as a code block.
- A proposed edit names the `test/check.ts` case that covers it, or the case to add. `just pi-check` runs the extension tests, and `just hooks-check` the hook tests.
- The tests start no session. A proposed edit that only a running pi can confirm says "test in a running pi" and what to look at.
- When an edit is not worth its risk, say so in place of the edit, with the reason.
- When a later task applies a proposed edit, change the status line of its entry to "Status: applied <YYYY-MM-DD>". The next review reads the open entries of this one.

## Files of the skill

| File       | Does                                                                                                                                                                          |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `facts.sh` | Fetches the release tags of pi, and writes the changelog, the diff of the guide and the API, the newest guide, API and examples, the pi names of each unit and the two checks |
| `test.sh`  | Self-check of `facts.sh` on a fake upstream repository. Run it after a change to the script                                                                                   |
