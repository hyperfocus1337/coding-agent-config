---
name: improve-issue-in-place
description: Fetch a GitHub issue, rewrite its description to be clearer and more actionable, then update it in-place via gh
allowed-tools: Bash(gh *)
disable-model-invocation: true
---

## Fetched issue data

- Issue JSON: !`gh issue view $ARGUMENTS --json number,title,body,labels,assignees,comments,url`
- Repo issue templates: !`find .github/ISSUE_TEMPLATE -name "*.md" -o -name "*.yml" 2>/dev/null | head -5 | xargs cat 2>/dev/null || echo "No issue templates found"`

## Your task

Rewrite the description of the fetched issue so that an engineer who picks it up cold can act on it, then update the issue in place.

1. **Body.** Use the repository issue template that fits. Without one, use these sections:
   - Bug: Problem, Steps to reproduce, Expected behaviour, Actual behaviour, Context.
   - Feature or task: Problem, Goal, Acceptance criteria as a checklist, Context.
   - Either: Notes for open questions, a proposed approach, and related issues.
2. **Facts.** Keep the scope and intent of the author. Do not invent specifics that the text and comments do not give: mark each gap with a placeholder such as `<!-- TODO: add reproduction steps -->`.
3. **Title.** Replace a vague title only. Bug: `[Component] Short description of what breaks`. Feature: `[Component] Add/support/enable <capability>`.
4. **Update.** Write the body to a file outside the repository, and run `gh issue edit $ARGUMENTS --body-file <file>`, with `--title "<title>"` for a new title. Confirm with `gh issue view $ARGUMENTS --json title,body,url`.

Then print a short summary:

- ✅ Issue #$ARGUMENTS updated
- URL: <url>
- Changes made: <bullet list of what you changed and why>
- ⚠️ Missing info flagged: <anything you could not fill in>
