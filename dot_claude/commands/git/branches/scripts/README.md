---
disable-model-invocation: true
---

# Branch survey

[`survey-branches.py`](survey-branches.py) is the read-only helper of [`/git:branches:cleanup`](../cleanup.md). It prints one verdict line for each local branch and each branch on `origin`. Chezmoi installs it at `~/.claude/commands/git/branches/scripts/survey-branches.py`.

## Candidates

| Class    | Test                                                                                         | Command                 |
| -------- | -------------------------------------------------------------------------------------------- | ----------------------- |
| `MERGED` | Local. A merged PR proves the merge, or the branch has no upstream and the base contains it. | `git branch -d` or `-D` |
| `STALE`  | Local. `%(upstream:track)` is `[gone]`, and no merged PR proves the merge.                   | `git branch -D`         |
| `REMOTE` | On `origin`. A merged PR proves the merge.                                                   | `git push` with a lease |

A merged PR proves the merge in two cases: the branch tip is the head commit of a merged PR of that branch, or the branch had a merged PR and the base contains the tip. The second case covers a branch that was reset to the base after its merge. Only PRs into the default branch count, so a stacked PR that was merged into another feature branch proves nothing.

A merged branch gets `-d` when the local base contains it, because git then checks the result a second time. After a squash merge, or when the local base is behind, it gets `-D`, because `-d` would refuse.

A long-lived branch such as `develop` is a candidate when its last PR into the default branch is merged. Do not approve it in the prompt.

## Kept branches

| Branch                                 | Reason                                                                            |
| -------------------------------------- | --------------------------------------------------------------------------------- |
| A branch with an open PR               | Work continues on it. The base branch of an open PR is also kept.                 |
| The current branch                     | Git refuses to delete a checked-out branch. Its remote branch can be a candidate. |
| The default branch                     | `main` or `master`, whichever the base resolves to.                               |
| A published branch without a merged PR | Nothing proves that the work is finished.                                         |
| A branch not merged into the base      | Its commits can exist nowhere else.                                               |

## Base branch

The base is the first of these that exists as a local branch: the target of `origin/HEAD`, `main`, `master`. Without a base, only stale branches are candidates. For a local branch, the containment test uses the local base and `origin/<base>`, because a PR merge lands on the remote first. For a branch on `origin`, it uses `origin/<base>` only, because an unpushed local merge does not protect the commits on the remote. The count of unmerged commits uses the same bases.

## Limits

- **No GitHub access:** if `gh` fails, for example in a GitLab repository or without a login, the script surveys local branches with git alone. It then has no remote candidates and cannot see open PRs. If only a later `gh` query fails, the open PRs still protect their branches.
- **Squash and rebase merges without a PR:** both create new commits, so the commits of the branch are not ancestors of the base. The script reports the branch as "not merged".
- **Number of PRs:** the script reads all open PRs, but only the newest 1000 merged PRs. A branch with an older merged PR is kept.
- **PRs in another repository:** the script reads only the PRs of the repository of `origin`. It does not see a PR from a fork to its parent repository.
- **Remotes:** only `origin` is surveyed for remote branches.

## Validate

The test uses disposable repositories and a fake `gh`.

```bash
ruff check --no-cache dot_claude/commands/git/branches/scripts
python3 -B dot_claude/commands/git/branches/scripts/test/test-survey-branches.py
```
