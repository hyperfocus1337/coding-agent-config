# git configuration

[`config`](config) is the global git config at `~/.config/git/config`. It adds the hooks in [`hooks`](hooks) to every repository with `[hook "<name>"]` sections.

| Hook                                                                   | Event                       | Runs in            | Does                                                                                                                           |
| ---------------------------------------------------------------------- | --------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| [`format-staged-files`](hooks/format-staged-files/README.md)           | `pre-commit`, `post-commit` | Agent sessions     | Formats the staged files. Never blocks a commit.                                                                               |
| [`block-secret-commits`](hooks/block-secret-commits/README.md)         | `pre-commit`                | Every `git commit` | Blocks a commit that adds a secret. Does not run for `git merge`, `cherry-pick`, `revert`, `rebase`, or `am`.                  |
| [`block-commit-attribution`](hooks/block-commit-attribution/README.md) | `commit-msg`, `pre-push`    | Agent sessions     | Blocks a commit message with a `Co-Authored-By:` trailer, an agent as author or committer, and a push that adds such a commit. |

These hooks need a git with config-based hooks. An older git, such as 2.43, ignores them and shows no error.

The two blocking hooks fail closed: without node 23.6 or later on the `PATH` of git, each commit is blocked.
