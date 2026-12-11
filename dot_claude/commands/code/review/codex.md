---
description: Review code changes with the Codex CLI and a model you choose.
argument-hint: "[<model>] [--uncommitted | --base <branch> | --commit <sha>] [<instructions>]"
allowed-tools: Bash(codex exec review:*), Bash(codex debug models:*), Bash(jq:*), Bash(date:*), Bash(git status:*), Bash(git symbolic-ref:*), Bash(git merge-base:*), Bash(git rev-parse:*), Write(//tmp/agent-scratch/codex-review-*/**), Edit(//tmp/agent-scratch/codex-review-*/**), Edit(//private/tmp/agent-scratch/codex-review-*/**), Read(//tmp/agent-scratch/codex-review-*/**), Read(//private/tmp/agent-scratch/codex-review-*/**)
disable-model-invocation: true
---

Review code changes with `codex exec review`. Do not change files in the repository. The arguments are: $ARGUMENTS

Run each shell command alone and with literal values. A command with `;`, `&&`, `$(...)`, or a shell variable can need approval.

## Arguments

The arguments are `[<model>] [--uncommitted | --base <branch> | --commit <sha>] [<instructions>]`. Each part is optional. Read them from left to right:

1. **Model:** if the first word is a Codex model, use it. Get the model names from `codex debug models | jq -r '.models[].slug'`. Use a full name, such as `gpt-6.2-sol`, as it is. A short name, such as `sol`, means the name that ends in `-sol` with the highest version. If the first word starts with `gpt-` but is not in the list, stop and show the list.
2. **Scope flag:** if the next word is a scope flag from the table below, use it and the ref after it, if the flag takes one. Stop with an error if the ref starts with `-` or contains `'`. Otherwise get its commit ID with `git rev-parse --verify --quiet '<ref>^{commit}'`, and stop with an error if that prints nothing. Use the commit ID, not the ref, in all later commands.
3. **Instructions:** all text that is left.

If the second word is a scope flag but the first word is not a model, stop and show the valid models: the first word is probably a mistyped model. Instructions that start with a model name, such as `sol`, need a scope flag before them.

| Scope flag        | Changes to review                                   |
| ----------------- | --------------------------------------------------- |
| `--uncommitted`   | The staged, unstaged, and untracked changes.        |
| `--base <branch>` | The changes on the current branch since `<branch>`. |
| `--commit <sha>`  | The changes that one commit made.                   |

Without a scope flag, use `--uncommitted` if `git status --porcelain --untracked-files=normal` prints anything. Otherwise use `--base <default>`. `<default>` is the output of `git symbolic-ref --short refs/remotes/origin/HEAD`, such as `origin/main`, or `origin/main` if that command fails. Check `<default>` as a ref in step 2.

For `--base`, get `<merge-base>` from `git merge-base HEAD <commit ID>`. Stop with an error if it prints nothing, for example in a shallow clone. If it is the same commit as `git rev-parse HEAD`, stop and say that there is nothing to review.

## Prompt

`codex exec review` does not accept a scope flag and a prompt together. It stops with `the argument '--commit <SHA>' cannot be used with '[PROMPT]'`. A scope flag only selects a fixed review prompt, so this command always sends a prompt with the same text, and no scope flag. The prompt is the text for the scope from the list below. With instructions, add an empty line and then the instructions.

- `--uncommitted`: Review the current code changes (staged, unstaged, and untracked files) and provide prioritized findings.

- `--base <branch>`: Review the code changes against the base branch '<branch>'. The merge base commit for this comparison is <merge-base>. Run `git diff <merge-base> HEAD` to inspect the changes relative to <branch>. Provide prioritized, actionable findings.

- `--commit <sha>`: Review the code changes introduced by commit <commit ID>. Provide prioritized, actionable findings.

The texts come from Codex CLI 0.175.0. The `--base` text adds `HEAD` to the `git diff` command, so uncommitted edits stay out of a branch review.

## Run

1. Get `<id>` from `date +%Y%m%d-%H%M%S-%N`. The directory `<dir>` is `/tmp/agent-scratch/codex-review-<id>`.
2. Write the prompt to `<dir>/prompt.md` with the Write tool. Codex reads the prompt on stdin, so quotes in it need no shell escape.
3. Run this command with a Bash timeout of 600000 ms. Leave out `-m <model>` when there is no model, so Codex uses its configured default model.

   ```sh
   codex exec review -m <model> --ephemeral - < <dir>/prompt.md 2> <dir>/stderr.txt
   ```

4. If the command fails, read `<dir>/stderr.txt` and show the error. Do not run the review again.
5. Otherwise show the review as Codex wrote it. Do not add findings. Name the model. Without a model argument, take it from the `model:` line in `<dir>/stderr.txt`, or say that the configured default model ran.

Codex runs with the sandbox from its configuration. This command does not force a read-only sandbox: in the devcontainer, Codex cannot start its read-only sandbox, and the reviewer then cannot run any command.
