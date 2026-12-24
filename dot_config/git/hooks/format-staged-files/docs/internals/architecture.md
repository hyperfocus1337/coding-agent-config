# format-staged-files architecture

How git starts the hook, and what each run does. [`implementation.md`](implementation.md) gives the reasons for the design.

## How git starts the hook

[`dot_config/git/config`](../../../../config) sets two hooks in `~/.config/git/config`, the global config file that git reads with no include:

```ini
[hook "format-staged-files"]
	event = pre-commit
	command = "command -v node >/dev/null || exit 0; NODE_COMPILE_CACHE=\"$HOME/.cache/node-compile-cache\" node \"$HOME/.config/git/hooks/format-staged-files/main.ts\" pre-commit \"$PPID\" || true"
[hook "format-staged-files-post"]
	event = post-commit
	command = "[ -f \"$(git rev-parse --git-path format-staged-files)\" ] || exit 0; command -v node >/dev/null || exit 0; NODE_COMPILE_CACHE=\"$HOME/.cache/node-compile-cache\" node \"$HOME/.config/git/hooks/format-staged-files/main.ts\" post-commit \"$PPID\" || true"
```

The `post-commit` hook starts `node` only when the `pre-commit` run left its record file, see [`git commit <path>`](implementation.md#git-commit-path).

`hook.<name>.command` with `hook.<name>.event` defines a config-based hook (see `git-config(1)` and `git-hook(1)`). Git runs the command in a shell for every commit. Because the hook is in the global config, it runs in every repository, with no install step for each repository.

A repository's own `.git/hooks/pre-commit` or `core.hooksPath` hook still runs. Git runs config-based hooks first and the hook in the hook directory last.

## What the hook does

1. [`main.ts`](../../main.ts) exits at once when no agent variable is set. A commit outside an agent costs one Node start, see [research](research.md).
2. It lists the staged files with `git diff --cached --raw`. For `git commit -a` and `git commit <path>`, git builds a temporary index and sets `GIT_INDEX_FILE`, so the list holds the files that this commit takes.
3. It runs the `command.ts` of `format-code` once. The run gets a `PostToolUse` payload that names all regular files without unstaged changes in `tool_input.file_paths`. The run has a limit of 30 s, and has its own process group. At the end or at the limit, the hook stops each process of the group that still runs. A guard process stops the group when the hook itself is stopped, see [the guard process](implementation.md#the-guard-process).
4. It runs `git add` on the files that a formatter changed. Git reads the index again after the `pre-commit` hook, so the commit takes the formatted version.
5. It writes the process ID of git, and the old blob ID and the path of each staged file, to `format-staged-files` in the git folder, and prints one line to stderr for each file.
6. After the commit, the `post-commit` run reads that record and deletes it. When the record has the process ID of this git and the real index still holds the old blob of a file, it copies the committed version into the index with `git reset`.

Each git call uses `--literal-pathspecs`, so a file named `[a].md` does not also stage `a.md`.
