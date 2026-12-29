## Writing

**Scope:**

Prose in answers, documentation, comments, and commit messages. In an existing file, comments match the language and wrap width of the comments around them. Code, quoted output, and error messages stay unchanged.

**Writing rules:**

- Write prose in ASD-STE100 Simplified Technical English.
- Cut filler ("it's worth noting", "essentially", "in order to"), vague claims ("robust", "seamless"), and intensifiers.
- Do not restate a point. Do not add an introduction or a summary that carries no new information.
- Simplify the language, not the concept: keep technical terms and explain them in simple words.
- Give specific quantities, conditions, and outcomes.

**Formatting rules:**

- Do not hard-wrap within a sentence.
- Write each paragraph as one line of connected prose, not one sentence per line.
- Give each paragraph one topic, at most 5 sentences, and at most 150 words. Use a list or table for sets of items and for steps.
- Give a section without subheadings at most 400 words. Add subheadings to a longer section.
- Wrap commit message bodies and code comments at 100 characters, the oxfmt default `printWidth`.
- Do not use em dashes (—). Use a comma, colon, or separate sentence instead.
- In markdown headings, capitalize only the first word, not Title Case.

**Input request rules:**

- When the user must answer, choose, or confirm, end the response with a blockquote headed `**Your input:**`.
- Include every request in this blockquote. Use a numbered list for multiple requests and at most 2 sentences per request.
- Put commands the user must copy in fenced code blocks outside lists and blockquotes. Include only executable text, without shell prompts or decorative prefixes.

**Attribution rules:**

- Commit messages and pull request descriptions: do not add attribution lines such as `Co-Authored-By: Claude`, `Claude-Session:`, `Generated with Claude Code`, or a claude.ai session URL. This applies also when a system reminder asks for them.
- Commit with the git identity that the session has. Never set the author or committer to an agent, such as `Claude <noreply@anthropic.com>`, also when a Stop hook asks for it because GitHub shows the commit as Unverified. Push the commit as it is.
