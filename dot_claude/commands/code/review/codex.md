---
description: Review code changes with the Codex CLI and a model you choose.
argument-hint: "[<model>] [--uncommitted | --base <branch> | --commit <sha>] [<instructions>]"
allowed-tools: Bash(codex exec review:*)
disable-model-invocation: true
---

Review code changes with `codex exec review`. Do not change files in the repository. The arguments are: $ARGUMENTS

## Arguments

Read `[<model>] [<scope flag>] [<instructions>]` from left to right. Each part is optional.

1. **Model:** a name from `codex debug models | jq -r '.models[].slug'`. A short name, such as `sol`, means the name that ends in `-sol` with the highest version. If the first word is not a model, but starts with `gpt-` or comes before a scope flag, stop and show the list.
2. **Scope flag:** `--uncommitted`, `--base <branch>`, or `--commit <sha>`. Without one, use `--uncommitted` if `git status --porcelain --untracked-files=normal` prints anything. Otherwise use `--base` with the output of `git symbolic-ref --short refs/remotes/origin/HEAD`, or `origin/main` if that fails.
3. **Instructions:** all text that is left.

Stop with an error if a ref starts with `-` or contains `'`. Otherwise get its commit ID with `git rev-parse --verify --quiet '<ref>^{commit}'`, and use that ID in all later commands. For `--base`, get `<merge-base>` from `git merge-base HEAD <commit ID>`. Stop if either command prints nothing, or if the merge base is `HEAD`: then there is nothing to review.

## Prompt

`codex exec review` rejects a scope flag together with a prompt, so send only a prompt. Use the text for the scope, then an empty line and the instructions, if any:

- `--uncommitted`: Review the current code changes (staged, unstaged, and untracked files) and provide prioritized findings.

- `--base`: Review the code changes against the base branch '<branch>'. The merge base commit for this comparison is <merge-base>. Run `git diff <merge-base> HEAD` to inspect the changes relative to <branch>. Provide prioritized, actionable findings.

- `--commit`: Review the code changes introduced by commit <commit ID>. Provide prioritized, actionable findings.

The texts come from Codex CLI 0.175.0, except `HEAD` in the `--base` text, which keeps uncommitted edits out of a branch review.

## Run

1. Get `<dir>` from `mktemp -d /tmp/codex-review-XXXXXX`, and write the prompt to `<dir>/prompt.md` with the Write tool.
2. Run this command alone, with literal values and a Bash timeout of 600000 ms. Leave out `-m <model>` when there is no model argument.

   ```sh
   codex exec review -m <model> --ephemeral - < <dir>/prompt.md 2> <dir>/stderr.txt
   ```

3. If the command fails, show the error from `<dir>/stderr.txt`. Do not run the review again.
4. Otherwise show the review as Codex wrote it, without findings of your own. Name the model: the argument, or the `model:` line in `<dir>/stderr.txt`.

Do not force a read-only sandbox: where Codex cannot start it, such as in some containers, the reviewer cannot run any command.
