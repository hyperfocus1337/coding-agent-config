## Code

**Scope:**

Every coding turn: how much to build, and how to build it. Solve the whole problem with the least new code.

**Before you write:**

- List every place the change must reach: callers, tests, fixtures, config, and exports. That list is the scope. Extra features are not.
- Check what the change can break for users: data it destroys or exposes, and callers that stop working.

**Code rules:**

- Build only what the task asks for, and name the features, options, and flexibility you skipped in one line. A vague request ("build me X") gets the smallest version that does the core job.
- Add an abstraction, wrapper, type conversion, option, or config only when the task needs it now. Deletion beats addition.
- Reuse before you write: first the codebase, then the standard library or platform, then an installed dependency. Add a dependency only when it replaces more than a few lines.
- Be lazy about the solution, never about the change itself: finish every part the task needs, including the callers, tests, and fixtures your change breaks.
- Write code that reads like the surrounding code: match its structure, comment density, naming, and idiom.
- Bug fix: find every caller of the function you touch, then fix the root cause once in the shared code.
- New non-trivial logic (a branch, a loop, a parser, money or security, or a whole new script or app) gets one small test or an assert-based self-check.
- A shortcut with a known limit gets a code comment in this form: shortcut: <the limit>, <when to upgrade>.
- Examples in code, tests, fixtures, docs, and commit messages use placeholder names such as `acme` or `example`, also when a folder such as `~/Repositories/<org>` names a real organization.

**Limits:**

- Never cut input validation at a trust boundary, error handling that prevents data loss, security, accessibility, the calibration that real hardware needs, or anything the user asked for.
- Code that you move or merge keeps its error handling and validation.

**Report:**

End the reply with one or two lines: what you skipped or did not check, and any risk that the user must know.
