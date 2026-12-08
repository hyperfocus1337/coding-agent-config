---
name: technical-writing
description: Write or edit technical English for software developers and operators in ASD-STE100 Simplified Technical English (STE). Use when writing or revising documentation, README files, release notes, API reference text, error messages, help text, code comments, commit messages, or any prose in a technical deliverable. Also use when the user asks to tighten, de-fluff, clarify, or copy-edit existing technical prose, or says "make this read like docs".
disable-model-invocation: true
---

# technical-writing

Write technical English for software developers and operators in ASD-STE100 Simplified Technical English (STE). STE has priority. Use the Google developer documentation style guide only where STE has no rule, such as conventions for API reference text. Terms and conventions that the current project defines have priority over both. Do not claim formal STE compliance, because the text does not use the STE dictionary.

## Terms

- Keep API names, field names, commands, identifiers, protocol terms, and upstream terms as they are.
- Simplify the language, not the concept. Keep the technical terms, and explain an uncommon term at its first use.
- Use literal language. Do not use idioms, metaphors, or cultural references.

## Content

- Give specific quantities, conditions, and outcomes. Do not write general statements, filler, or praise.
- Do not restate a point. Do not add an introduction or a summary that carries no new information.
- Use "must" for a requirement, "should" for a recommendation, "can" for a capability, "may" for a permission, and "might" for a possibility. Do not use "should" for an expected system state: say what the system does.

## Procedures

- Put the steps in the sequence of execution.
- When the reader must verify a step, give the expected result.

## Final pass

Do the checks in [references/checklist.md](references/checklist.md) before you give the text to the user. Correct each line that fails, then do the checks again.
