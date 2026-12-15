---
description: Validate the findings of an earlier review in this conversation, then fix the ones that hold.
argument-hint: "[<instructions>]"
disable-model-invocation: true
---

Validate the findings of the most recent code review output in this conversation, such as the output of `/codex:review`, `/code:review:codex`, or `/code:review:claude-code`. If the conversation has no review output, stop and say so.

For each finding, read the code at its location and the code around it. Do not trust the finding: show from the code that the problem exists, and run a command or a test where that gives better evidence. Do not change files before you give all verdicts.

Give each finding one verdict:

- **Valid:** the problem exists as the finding describes it.
- **Partly valid:** the problem exists, but its location, cause, priority, or fix is wrong. Give the correction.
- **Invalid:** the problem does not exist. Give the reason from the code.

Report the findings in the order of the review, each with its verdict, its `file:line`, and the evidence.

Then fix the valid and partly valid findings, highest priority first. For a partly valid finding, fix the problem as you corrected it. After the fixes, run the tests and checks that cover the changed code. Report each fix, and each finding that you did not fix with the reason.

$ARGUMENTS
