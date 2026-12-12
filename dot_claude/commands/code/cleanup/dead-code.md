---
description: Find and remove dead code, with tests run before and after.
disable-model-invocation: true
---

Find dead code and remove only what the tests show is safe to remove.

- Find candidates with the dead-code tool that the project already has, such as knip for TypeScript. Without one, search for the references of each export, file, and dependency.
- Keep a config file, an entry point, an API route, and anything that is loaded by name at run time, unless you can show that nothing loads it. A tool reports these as unused when it cannot see the caller.
- Write the candidates and the reason for each to `.reports/dead-code-analysis.md`.
- Run the tests before the first deletion. Stop if they fail, because a failing baseline cannot show which deletion broke something.
- Delete one candidate, then run the tests again. Roll back a deletion that makes them fail.
- Report each deletion, each rollback, and each candidate you kept.
