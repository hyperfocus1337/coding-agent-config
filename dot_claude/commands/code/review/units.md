---
description: Review code units with parallel subagents for one focus, and fix each finding that a test confirms.
argument-hint: "[bugs|speed|rules|simplify|gaps|all] [<unit path> ...]"
disable-model-invocation: true
---

Review the units for one focus with parallel subagents, and fix each confirmed finding. The first word of the arguments is the focus, `bugs` by default. The other words are unit paths. Without a path, a unit is each module of the repository: a package, a service, or a directory with its own tests. The record is one commit per unit.

| Focus      | Find                                                                                                                       | Confirmed when                                                  |
| ---------- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `bugs`     | Wrong behavior, races, unhandled errors, leaked processes or temporary files, hangs                                        | A new test is red before the fix and green after                |
| `speed`    | Work that each call repeats, subprocesses in series that can run in parallel                                               | The unit tests stay green and 10 timed runs have a lower median |
| `rules`    | Breaks of the rules that the repository documents, such as in `AGENTS.md` or `CLAUDE.md`, and of `~/.claude/rules/code.md` | The unit tests stay green                                       |
| `simplify` | Dead code, duplicate code, code that the platform, a dependency or a sibling unit already gives                            | The unit tests stay green                                       |
| `gaps`     | Logic with no test, README or docs that differ from the code                                                               | The new test is green and fails on a mutated line               |

With `all`, each agent does the five rows in table order.

## Steps

1. **Baseline.** Find the test, lint and type-check commands of the repository, and run each once with its output in a scratchpad log. A failure here is not a finding of this run.
2. **Fan out.** Start the subagents in one message, each set to the model of this session by name. An agent that cannot start subagents does the units itself, in series, by the same rules.
   - Size: count the source lines of each unit, with tests and docs excluded. Give each agent about 3,000 source lines of whole units, and each unit to one agent only.
   - Prompt: the unit paths, the focus row, the baseline log paths, and the rules under "Subagent rules".
3. **Merge.** Apply the outside edits that the agents returned, in series. Then run the `/git:commit:parallel` command once, with the paths that the agents returned and your outside edits as the include list, and one commit per unit with the outside hunks that belong to it.
4. **Check.** Run the baseline commands again. Fix each failure that the baseline did not have. If you cannot, undo the changes of its unit by edits and list it as open. Commit both the same way as step 3.
5. **Report.** Give the count of commits per unit and the open items, each with file, line and the reason it was not fixed.

## Subagent rules

- Read every source file, test, README and doc of the unit in full before the first finding. Read also each file of another unit that the unit imports or runs.
- Read the unit in use too: the transcripts of the sessions in this repository, in `~/.claude/projects`, `~/.codex/sessions`, `~/.pi/agent/sessions` and `~/.omp/agent/sessions`, show what it did to real work. An error, a workaround, a slow call or a wrong result is a lead for the focus. Sessions after the last change of the unit ran the current code. A lead still needs its "Confirmed when", and a test takes placeholders, not names, paths or secrets from a transcript.
- Edit only inside your own units. Return each change to a file outside them as an exact old text and new text: other sessions edit those files at the same time.
- Run only the tests of your own units, and the tests of each unit that imports yours. A unit with no test gets one in the form of the tests of its sibling units.
- Fix a finding only when it meets the "Confirmed when" column. Return the others as open items, and also each fix that the user would notice in use: a changed message, exit code, default, config key or command.
- Do not commit. Return per unit: the paths you changed, the fixes made, the open items, and `complete` or the files not read.

Arguments: $ARGUMENTS
