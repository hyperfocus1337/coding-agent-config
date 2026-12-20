---
name: herdr-mod-review
description: Review the Herdr mods in dot_config/herdr-app/mods/ against the mod guide and the API of the newest Herdr release, and write a report of the edits to make and of the mods and workarounds to remove.
argument-hint: "[baseline version]"
allowed-tools: Bash(.claude/skills/herdr-mod-review/scripts/facts.sh:*), Bash(git -C:*), Bash(git rev-parse:*), Bash(rg:*), Bash(fd:*)
disable-model-invocation: true
---

## Context

- Repository root: !`git rev-parse --show-toplevel`
- Argument: $ARGUMENTS

## Your task

Write a report of what the newest Herdr release asks of the mods in `dot_config/herdr-app/mods/`. Only write files under `dot_config/herdr-app/docs/mod-reviews/`. The mods, `keys.json` and the layout stay as they are, because another session can edit them at the same time: put every fix in the report as a proposed edit.

The **guide** is the `AGENTS.md` that Herdr ships: its own rules for mod authors, and with `herdr.d.ts` the only source for a rule. Run the script from the repository root. `S` is short for `.claude/skills/herdr-mod-review/scripts`, and `$OUT` is the scratchpad directory, or `/tmp/herdr-mod-review-<YYYY-MM-DD>` when the session has none. Neither is a shell variable: write both out in full in each command.

### 1. Collect

Run `S/facts.sh $OUT [baseline version]`. Its header comment lists the files it writes. It prints `summary.txt`: the newest release, the installed version, the baseline, the earlier review and one line per mod.

- If the script fails, report its output and stop.
- `check/` and `types/` read the mods that chezmoi applied. When the summary lists applied mods that differ from the source, say in the report header which mods, and take the findings of those mods from the source text.
- When the installed version is older than the newest release, each finding that needs the newest release says "after the update to <version>".

### 2. Read

Read these files in full before the first finding:

- `$OUT/guide/AGENTS.md` from "## Mods" to the end, each other section that a mod uses (overlays, windows, commands, layout options), and `$OUT/guide/herdr.d.ts`.
- `$OUT/changelog.md` and `$OUT/rules.diff`.
- Every source file, `mod.json` and README of every mod, and `dot_config/herdr-app/mods/README.md`. A `.tmpl` file is a copy of the file in `dot_config/herdr-app/lib/` that its `include` line names: review each lib file one time.

### 3. Rules

A rule is a sentence of the guide or a doc comment of `herdr.d.ts` that tells a mod author what to do: the "Rules" list of "A mod", "Check before you finish", "Keep in mind", and each "never", "don't", "use X, not Y" and "must" in the sections you read.

- Give each rule one verdict per mod: follows, breaks (with file and line) or does not apply.
- In a clone, the rules apply to its own code: the changed lines in `clones/<mod>.own.diff` the files that the diff lists as "Only in" the clone folder, and the lib files that its `.tmpl` files name. Code that is the same as the original is Herdr's own practice.
- A rule on a `+` line of `rules.diff` is new since the baseline: mark its findings "new in <version>".
- Done when every rule has a verdict for every mod. Only the breaks go in the report. Give the number of rules in the header.

### 4. API

Find what the release broke or changed under a mod.

- `check/<mod>.txt`: a failed check is a breakage. Each `WARN` line is a finding: the guide says which rule it comes from. For a clone, a warning that `check/<mod>.original.txt` also has comes from the original, and is no finding.
- `types/<mod>.txt`: a line counts when the name in it comes from `herdr`, `gpui-kit` or `gpui-base`, such as an export that is gone, a changed argument list or a field that is gone. The other lines come from the untyped code of the mod.
- `commands/<mod>.txt`: each line is a command that the newest release does not have. Find what replaced it in `$OUT/guide/commands.md`.
- Each `-` line of `rules.diff` in `herdr.d.ts` and `commands.md`, and of `gpui-kit.diff` when the script wrote it: search the mods for the name with `rg -n -w`. A mod that uses a name whose doc comment changed is a risk: say what changed.
- Each `@deprecated` name in `$OUT/guide/*.d.ts`: search the mods for it.
- Done when every line of these files and every `-` line has a verdict: finding, or not used by a mod.

### 5. Clones

A mod with `cloned_from` in `mod.json` is a clone of a shipped mod. Herdr never updates a clone. `clones/<mod>.diff` shows what Herdr changed in the original since `cloned_from.version`.

- Give each hunk a verdict: ported (the clone has the change), to port (with the proposed edit of the clone), or does not apply (the clone replaced that code: say with what).
- When the diff has hunks and none is left to port, propose the edit that sets `cloned_from.version` to the newest release, so that the next review starts there. With hunks to port, make that edit the last line of the finding.
- "gone in <version>" in the summary means that Herdr removed the original: find in the changelog and the guide what replaced it.

### 6. Remove

Find what Herdr now does itself. Each item gets one verdict: still needed, replaced in <version> (with what replaces it, and what the user loses), or wrong (the guide says something else: quote it).

- Each mod: compare what its README says it does with the "New" entries of `changelog.md`, the `+` lines of `rules.diff` and the commands of `$OUT/guide/commands.md`. The verdict can be for one command or one part of a mod.
- Each clone: it exists for its differences from the original, which its README lists. When the original gives a difference through a setting or a layout option, the clone can lose that code, and with no difference left it can go.
- Each workaround: each item of "Writing a mod" and "Kept window mods" in `mods/README.md`, each item of "Not ported" in `dot_config/herdr-app/README.md`, and each comment in the mod code that names a limit of Herdr (`rg -n -i "herdr (does not|has no|cannot|never|only)|workaround|shortcut:" dot_config/herdr-app/mods`).
- A proposed removal of a mod names every place it reaches: the mod folder, its blocks in `layouts/compact.json`, its keys (the documents in `.claude/rules/herdr-keys.md`), the templates in it that copy lib files, and the kept window steps of `mods/README.md`.
- Done when every mod, every clone and every workaround has a verdict.

### 7. Earlier review

When the summary names an earlier review, read each of its entries with "Status: open". An entry that is still true goes into this report with "open since <version>". Count the others as closed in the header.

### 8. Verify

Check each finding before it goes into the report. Correct or drop a finding that fails a check.

- The old text of each proposed edit is in the file: `rg -F -n '<one line of the old text>' <file>`.
- Each quoted rule is in the guide, and each function, field or command that a proposed edit uses is in `$OUT/guide/`: `rg -F -n '<text>' $OUT/guide`.
- For "replaced in <version>", read the code of the shipped mod or the text of the guide and confirm that it covers the same case as the mod.

### 9. Write

Write `dot_config/herdr-app/docs/mod-reviews/<newest release>.md` with the template below. When the file exists, add `-2`, `-3` and so on to the name: the script takes the baseline of the next review from the newest name. chezmoi does not manage `docs/`: the file in the repository is the only copy, so no apply follows.

- Report to the user in a few lines: the path of the report, the number of entries of each kind, and the most important proposed edit. Do not commit.

## Report template

````markdown
# Herdr mod review <newest release>

Reviewed on <YYYY-MM-DD>. Herdr <newest release> is the newest release, and <installed> is installed. The baseline is <baseline>, from <the earlier review, the lowest `cloned_from.version` or the argument>. <N> rules checked for <M> mods. <C> entries of the earlier review are closed.

| Mod | Breakage | Rule | Clone | Remove |
| --- | -------- | ---- | ----- | ------ |

One row per mod with the number of entries of each kind, and one row for the shared documents.

## <mod>

One section per mod with a finding, breakage first. Each finding is a subsection:

### <what to change, in a few words>

- Kind: breakage, rule, clone or remove
- Status: open, or open since <version>
- Source: the guide section with the quoted rule, the changelog release with its line, or the name in `herdr.d.ts`. "New in <version>" when the baseline did not have it.

What the mod does, with file and line, and why that differs from the source. Then the proposed edit:

```js
// old, <file>:<line>
<exact old text>
// new
<new text>
```

## Shared documents

The findings for `mods/README.md` and `README.md`, in the same form.

## No findings

One line per mod with no finding. Then one line per workaround that is still needed, with the reason.

## Not checked

What the review could not check, with the reason: a mod that is not applied, a missing `tsc`, a fetch that failed.
````

Rules for the report:

- Give a removal of a file or a folder as a list item with the path, not as a code block.
- `herdr-app check` gives no live agents, terminals or windows. A proposed edit that only the running app can confirm says "test in the running app" and what to look at.
- When an edit is not worth its risk, say so in place of the edit, with the reason.
- When a later task applies a proposed edit, change the status line of its entry to "Status: applied <YYYY-MM-DD>". The next review reads the open entries of this one.

## Files of the skill

| File       | Does                                                                                                                                                          |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `facts.sh` | Fetches the release tags of Herdr, and writes the changelog, the diffs of the guide and the API, the diff of each clone's original and the checks of each mod |
| `test.sh`  | Self-check of `facts.sh` on a fake upstream repository. Run it after a change to the script                                                                   |
