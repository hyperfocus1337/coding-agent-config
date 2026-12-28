---
disable-model-invocation: true
---

# git slash commands

Shorthand command names and what they map to.

## Setup

| Command | Description                                |
| ------- | ------------------------------------------ |
| `init`  | Create a git repository with a main branch |

## Commit

Stage and commit working directory changes.

| Command               | Description                                             |
| --------------------- | ------------------------------------------------------- |
| `commit:any`          | Route to the commit command that fits the changes       |
| `commit:single`       | Create a git commit                                     |
| `commit:task`         | Commit one task's changes from the current conversation |
| `commit:conversation` | Commit this conversation's changes as scoped commits    |
| `commit:parallel`     | Same as `commit:conversation`, safe with other sessions |
| `commit:multiple`     | Split changes into several commits                      |
| `commit:extend`       | Fold changes into one or more existing commits          |
| `commit:split`        | Split the previous commit into separate commits         |
| `commit:push`         | Commit and push                                         |
| `commit:plan`         | Plan the commits a commit command would make            |
| `commit:only`         | Commit only the given files and folders                 |
| `commit:audit`        | Check the changes in the commits of a commit command    |

### Choosing a commit command

Run `commit:any` to have the choice made for you. It reads the tree and routes to one of the commands below, then that command runs its own process. Pick a command yourself when you already know which one you want, or when you want no routing step in front of it.

The four commit commands differ on two axes: which changes they take, and how many commits they make.

| Scope of changes                     | One commit      | Many commits          |
| ------------------------------------ | --------------- | --------------------- |
| Whole working directory              | `commit:single` | `commit:multiple`     |
| Everything this conversation changed | (none)          | `commit:conversation` |
| One task from this conversation      | `commit:task`   | (none)                |

`commit:single` and `commit:multiple` take every change in the working directory, including changes that were there before the conversation started.

`commit:conversation` and `commit:task` build an include list and an exclude list before they stage, and leave pre-existing changes uncommitted. Every commit command prints one line per commit and nothing else.

`commit:parallel` takes the same changes as `commit:conversation`, for when other sessions commit on the same branch at the same time. It builds each commit in a private index and moves the branch only if no other commit landed first, so it never commits the work of another session. Every session that commits must use it. See [`commit/README.md`](commit/README.md#parallel-sessions).

`commit:task` takes an optional scope argument; without one it takes the last request in the conversation. `commit:extend` folds changes into one or more existing commits instead of creating one. `commit:split` does the reverse: it undoes `HEAD` and recommits it as one commit per logical unit. It takes the reason for the split as its argument.

### How `commit:any` routes

It decides the same two axes, then adds two checks the table does not cover.

1. No changed paths: it says the tree is clean and stops.
2. The changes only touch paths the most recent commit touched, they correct that commit, and the commit is unpushed: it routes to `commit:extend`.
3. Scope: a changed path it cannot tie to this conversation means foreign changes are present, so it picks a conversation command, which excludes them. When the session started at the command it has no history to tie paths to, so it picks a working directory command.
4. Count: one logical unit picks the one-commit command, two or more pick the many-commits command.

Its argument is a free-text hint. When the hint is a list of existing paths, it routes to `commit:only` with those paths before step 2. Otherwise it passes the hint on when it routes to `commit:task`.

Routing works because every command in the table above stays model-invocable. Adding `disable-model-invocation: true` to one of them removes it as a target, and `commit:any` loses that route without reporting an error. `commit:any` itself carries the flag: it runs only when typed, so nothing commits by routing on its own.

### Planning commits

Run `commit:plan` to see the commits before they exist.
Its argument names the target: `conversation`, `parallel`, `multiple`, `task` with an optional scope, or `extend` with an optional commit.
Without a valid target, it lists the targets and stops.
It reads the target command file and applies its rules up to the first staging step, so the plan uses the same boundary and grouping as the target.

It prints each commit as a subject with its paths, and lists every path it leaves out with a reason.
For `extend`, it prints each existing commit that a change folds into, with amend or fixup, and marks a pushed commit `(pushed)`, because the rebase rewrites it.
When the conversation edited files in other git repositories, it gives each repository its own section, marked `(external)`, and the target command commits there too.
Ask for changes to the plan, for example "merge 1 and 2", then run the target command or `commit:any`: both follow the plan with your changes.

### Auditing commits

Run `commit:audit` after a commit command to check its work. Without an argument, it checks every commit that a commit command printed in this conversation. With SHAs or a range, it finds the session that printed each commit in the transcripts under `~/.claude/projects/`, so a new session can audit too. It ties every added and removed line to an edit of the owner session. When it cannot, it searches the transcripts of the other sessions in the repository and names the session that made the line.

Each commit gets one verdict: `ok`, `foreign`, `reverts`, `incomplete`, `mixed`, or `unknown`. For each verdict that is not `ok`, it names the command that fixes it. It commits nothing and edits no files. A hunk of another session is an error for `parallel`, `conversation`, and `task`, and is expected for `multiple`, `single`, and `push`, which take the whole working directory.

The report has up to four tables. `Identified commits` holds one verdict per commit and always prints. `History` lists each commit that a later command rewrote, with the SHA the commit command printed. `Findings` holds one row per hunk that fails a check, and `Potential fixes` lists the commands to run, in order. The audit leaves out a table that has no rows, so a clean run prints only the commits table and two status lines.

See [`commit/README.md`](commit/README.md) for how the commit commands stage part of a file, check a commit, and load context.

## Push

Send commits to a remote.

| Command | Description                                                |
| ------- | ---------------------------------------------------------- |
| `push`  | Push the current branch to origin, ask about other remotes |

## Branches and worktrees

Remove stale branches and worktrees, move a worktree to the main folder, and configure worktree paths. [worktrunk](../../../dot_config/worktrunk/README.md) (`wt`) creates, lists, and merges worktrees, and these commands add what it does not do.

| Command               | Description                                                 |
| --------------------- | ----------------------------------------------------------- |
| `branches:cleanup`    | Delete gone or merged branches, after confirmation          |
| `worktrees:cleanup`   | Remove merged worktrees and branches, ask about `[gone]`    |
| `worktrees:configure` | Set `worktree.useRelativePaths` for container + host access |
| `worktrees:move`      | Move all changes to the main folder, remove the worktree    |

`branches:cleanup` deletes merged branches, local and on `origin`, and local branches whose remote is gone, after you confirm an overview of the candidates. It keeps every branch with an open PR, and it offers to turn on automatic branch deletion on GitHub. See [`branches/scripts/README.md`](branches/scripts/README.md) for the full include and exclude list, how the default branch is resolved, and when a squash merge is not detected.

`worktrees:move` also moves ignored files, such as `.env`, which git deletes with a worktree. `worktrees:cleanup` runs `wt step prune`, keeps a worktree that holds such files, and asks you about it. See [`worktrees/scripts/move/README.md`](worktrees/scripts/move/README.md) for what moves and what stops the move.

## History

Summarize or rewrite existing commits.

| Command               | Description                                                |
| --------------------- | ---------------------------------------------------------- |
| `changelog`           | Generate a changelog for a time period                     |
| `revert`              | Undo the commits this conversation made                    |
| `rewrite:author`      | Rewrite author of the whole branch or last N commits       |
| `rewrite:attribution` | Remove agent attribution from the branch or last N commits |
| `rewrite:date`        | Set an absolute date on the most recent commit             |
| `rewrite:shift-dates` | Shift dates of the last N commits by hours                 |

`revert` is the counterpart to the commit commands: it selects the commits by the same conversation boundary they use, then undoes them. It takes a scope argument the same way `commit:task` does, and also accepts a plain commit count. It keeps the file changes in the working directory, unstaged, so the undo loses nothing. The method depends on the commits: unpushed commits that sit contiguous at `HEAD` are dropped with `git reset --mixed`, and pushed commits or a non-contiguous set get `git revert` commits instead. Ask for the changes to be discarded if you want that; the command never does it on its own.

`rewrite:author`, `rewrite:attribution`, `rewrite:date`, and `rewrite:shift-dates` rewrite git history, so they all show current commits, warn about force-pushing, and confirm before running. There is no named-argument (`--flag`) syntax in slash commands, only positional slots and free text, so each command is written to be called three ways:

- Bare, then interviewed: run the command with no arguments and answer the questions it asks. You never need to remember argument order, and you see the affected commits before anything changes. This is the safest default.
- Natural language: describe the values after the command, for example `/git:rewrite:author "Jane Doe <jane@x.com>" last 5 commits`. The intent is parsed, so order does not have to be exact.
- Positional: fastest for repeat use once you know the slots. Type the command and pause to see the `argument-hint` reminder.

Argument slots per command:

- `rewrite:author`: author string (quoted, `"Firstname Lastname <email>"`), then an optional commit count. Give `all` to rewrite the entire branch from the root. Without a count, the command asks for the scope.
- `rewrite:attribution`: the same slots as `rewrite:author`. It also removes every co-author trailer, for agents and humans, and other agent lines such as `Claude-Session:` and "Generated with", unless you ask to keep them.
- `rewrite:date`: a timestamp with a timezone offset, for example `"2026-07-14 09:30:00 +0200"`. Applies to the most recent commit only.
- `rewrite:shift-dates`: signed hours (`+2`, `-3`), then how many commits back from HEAD to shift.

Each command recommends creating a backup ref first (`git branch backup/<branch> HEAD`) so a bad rewrite is one `git reset --hard backup/<branch>` away. `rewrite:shift-dates` works on both GNU (Debian/Linux) and BSD (macOS) `date`.
