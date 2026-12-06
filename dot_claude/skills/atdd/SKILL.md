---
name: atdd
description: Use when the user wants failing Playwright acceptance tests for a user story before implementation starts (acceptance test driven development).
argument-hint: "[story text, file, or issue reference]"
disable-model-invocation: true
---

# ATDD

Write failing Playwright acceptance tests for a user story. The tests define "done". Do not implement the story.

## Get the story

Use `$ARGUMENTS` to find the story:

- Story text: use it as given.
- A file path or an issue reference: read the story and its acceptance criteria from it.
- Empty: ask the user for the story.

If the story has no acceptance criteria, stop and ask the user for them.

## Clarify the acceptance criteria

If a criterion is ambiguous, incomplete, or has more than one meaning, interview the user with the `grilling` skill before you write tests. Ask about:

- What each criterion means in concrete, testable terms.
- Boundary conditions and edge cases that the criteria imply but do not state.
- Expected behavior in error and failure scenarios.

Skip this step when all criteria are clear and testable.

## Write the tests

- Write Playwright tests for all acceptance criteria, in Given/When/Then form.
- Give each test a name that states the expected behavior.
- Map one criterion to more than one test when that is necessary for full coverage.
- If the story has an ID, put it in the `test.describe` name, for example `test.describe('Email/Password Login (ABC-123)', () => {`.
- Put the tests in the project's existing acceptance or end-to-end test directory. If there is none, ask the user where they go.
- Run the tests. Make sure that each test fails because the behavior is missing, not because of a setup, syntax, or selector error.

## Hand off

When all tests are written and fail for the correct reason, stop and tell the user:

> Acceptance tests are written and fail. Implement the story test-first with the `tdd` skill, then run the acceptance tests to make sure they pass.

Do not implement the story. Do not write unit tests.
