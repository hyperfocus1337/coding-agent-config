# Settings

- **One repository:** run this command in the repository to turn the hook off there. The `post-commit` hook then finds no record file and does not start `node`.

  ```sh
  git config hook.format-staged-files.enabled false
  ```

- **One commit:** use `git commit --no-verify` in your own terminal. It also skips the guards `block-secret-commits` and `block-commit-attribution`, so dcg blocks this flag in an agent.
- **A test that commits:** see [Shared conventions](../../../../../../dot_claude/hooks/README.md#tests-and-shortcuts).

`AGENT_HOOKS_DISABLE` does not turn this hook off. The hook removes the variable before it runs the formatters, so a formatter that [`/toggle-hook`](../../../../../../dot_claude/hooks/toggle-hook/README.md) turned off in the agent still formats the commit.

The repository keys of `/toggle-hook --repo` do apply. Each formatter reads `agent-hook.<hook>.enabled` itself, and `format-code` also reads the key of each of its formatters. So a formatter that is off for a repository does not format a commit there either.
