---
name: repo-review
description: Review the code units of this repository with parallel subagents and fix what a test confirms. One focus per run (bugs, speed, rules, simplify, gaps).
argument-hint: "[bugs|speed|rules|simplify|gaps|all] [unit path ...]"
disable-model-invocation: true
---

Review the named units, or all of them, for one focus, and fix each confirmed finding. The first word after the skill name is the focus, `bugs` by default. With `all`, each agent does the five rows in table order. The user reads no report and no diff: the record is one commit per unit, and the last message lists only what was left open.

A unit is `dot_claude/cli`, or one child directory of `dot_claude/hooks`, `dot_config/git/hooks`, `dot_pi/agent/extensions`, `dot_claude/mods` or `scripts`.

| Focus      | Find                                                                                 | Confirmed when                                                  |
| ---------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| `bugs`     | Wrong behavior, races, unhandled errors, leaked processes or temporary files, hangs  | A new test is red before the fix and green after                |
| `speed`    | Work that each call repeats, subprocesses in series that can run in parallel         | The unit tests stay green and 10 timed runs have a lower median |
| `rules`    | Breaks of `docs/hooks/authoring.md` (hooks only) and `dot_claude/rules/code.md`      | The unit tests stay green                                       |
| `simplify` | Dead code, duplicate code, code that Node, the shell or a sibling unit already gives | The unit tests stay green                                       |
| `gaps`     | Logic with no test, README or docs that differ from the code                         | The new test is green and fails on a mutated line               |

1. **Select.** Read `docs/reviews/reviewed.tsv`, the shared record of `repo-review` and `hooks-review`: each line is a unit, a focus, a model and a commit. Drop each unit that has a line for this focus and the model of this session with no later change: `git diff --quiet <commit> -- <unit>`. A unit that the user named is never dropped.
2. **Baseline.** Run `just hooks-check` and `just pi-check` once, each with its output in a scratchpad log. A step that fails here is not a finding of this run.
3. **Fan out.** Start the subagents in one message, each set to the model of this session by name. An agent that cannot start subagents does the units itself, in series, by the same rules.
   - Size: count the source lines of each unit, with tests and docs excluded. Give each agent about 3,000 source lines of whole units, and each unit to one agent only.
   - Prompt: the unit paths, the focus row, the baseline log paths, and the rules under "Subagent rules".
4. **Merge.** Apply the outside edits that the agents returned, in series. Add a `reviewed.tsv` line `<unit> <focus> <model id> <HEAD at start>` for every unit that an agent completed, changed or not. Then run the `git:commit:parallel` command once:
   - Include list: the paths that the agents returned, your outside edits and `reviewed.tsv`.
   - Units: one per unit, with the outside hunks that belong to it, and one for `reviewed.tsv`.
5. **Check.** Run the two baseline commands and `just check-changed` again. Fix each failure that the baseline did not have. If you cannot, undo the changes of its unit by edits and list it as open. Commit both the same way as step 4.
6. **Report.** Give the count of commits per unit and the open items, each with file, line and the reason it was not fixed.

## Subagent rules

- Read every source file, test, README and doc of the unit in full before the first finding. Read also each file of another unit that the unit imports or runs.
- Edit only inside your own units. Return each change to a file outside them as an exact old text and new text: other sessions edit those files at the same time.
- Run only the tests of your own units, and the tests of each unit that imports yours. A unit with no test gets one in `test/`, in the form of its sibling units.
- Fix a finding only when it meets the "Confirmed when" column. Return the others as open items, and also each fix that the user would notice in use: a changed message, exit code, default, config key or command.
- Do not commit. Return per unit: the paths you changed, the fixes made, the open items, and `complete` or the files not read.
