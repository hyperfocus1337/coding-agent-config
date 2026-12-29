# What block-commit-attribution checks

## At the commit

Git starts the hook on each `git commit`, and on each `git merge` that makes a merge commit, in each repository, with the path of the message file. The hook checks only when the commit runs in an agent session. It uses the same variables as [`format-staged-files`](../../../format-staged-files/README.md#what-it-checks): `CLAUDECODE=1`, `PI_CODING_AGENT=true`, `OMPCODE=1`, or `CODEX_THREAD_ID`.

The hook blocks when a line of the message starts with `co-authored-by:`, case-insensitive. Like git, it also accepts spaces or tabs before the colon, as in `Co-Authored-By :`. It does not read the name after it, so it blocks every agent, also one that does not exist yet, with no list to keep current.

The hook also blocks when the email address of the author or the committer is at `anthropic.com` or `openai.com`, or at a subdomain. It reads both from `git var`, so it sees `GIT_AUTHOR_*` and `GIT_COMMITTER_*`, `--author`, `user.*`, and the author that `--amend` keeps. It does not read the name, because Claude is also the name of people. An `--amend` of a commit that already has an agent author needs `--reset-author`.

Git writes the message to one file for each form: `-m`, a second `-m`, `-F <file>`, a heredoc on `-F -`, and the editor. So the hook checks all of them. These pass:

- The trailer text inside a line, for example in a sentence of the body.
- A `#` comment line, and the diff that `git commit -v` adds below the scissors line.
- `git log --grep`, `git commit-tree`, and every other command that does not run the `commit-msg` hook, such as `git cherry-pick` and a plain `git rebase`. The check at the push finds these.

The hook also blocks a human co-author in an agent session. In an agent's commit, a human trailer occurs only when you ask for one, or when the agent rewrites a message that already has one. In those cases, commit by hand. A commit that you make yourself does not get the hook.

## At the push

Git starts the hook on each `git push`, with the refs on stdin. In an agent session, the hook lists the commits that the push adds and that neither a remote-tracking branch nor the pushed branch on the remote has. It blocks when one of them has an address at `anthropic.com` or `openai.com` as author, committer, or `Co-Authored-By:` trailer. The message names each of these commits. A human co-author passes here, because you can have made that commit by hand.

A commit that a remote already has passes, so an old commit of an agent in the history does not block a push. The hook knows the state of the remote only from the objects in the clone: after a push by someone else, run `git fetch` first. These routes do not run the hook:

- A commit through the GitHub API or the GitHub website, such as a squash merge. GitHub adds a `Co-authored-by:` line for each author in the branch, so keep agents out of the commits of the branch.
- `git push --no-verify`, which the [`local.git_hooks`](../../../../../dcg/README.md#custom-packs) pack of dcg blocks where dcg is on.
