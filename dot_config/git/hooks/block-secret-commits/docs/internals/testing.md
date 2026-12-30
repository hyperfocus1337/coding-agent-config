# Testing

[`test/check.ts`](../../test/check.ts) is the end-to-end check for `main.ts` and the hook command. Run it from the hook folder:

```sh
node test/check.ts
```

`just hooks-check` runs it with the checks of the other hooks.

Run the check after each change to the hook, and after each edit to `conf/betterleaks.toml`. A config error stops betterleaks, and the scan then fails open with a warning. A passing check is the only proof that the name rules still load.

## What it needs

- **Node 23.6 or later**, which runs `.ts` files without a flag.
- **git** with config-based hooks, to build the throwaway repos and run the commits.
- **betterleaks 2** on `PATH`, for most cases. Without it, the check runs only the cases in [Cases that run without betterleaks](#cases-that-run-without-betterleaks) and prints one `skip` line for the others.

## How it runs

The check reads the hook command from [`dot_config/git/config`](../../../../config) and sets it through `GIT_CONFIG_*` variables, with `GIT_CONFIG_GLOBAL=/dev/null`. `HOME` is a temporary folder that links to this hook folder, so the check runs this source and not the deployed copy.

Each case builds a throwaway git repo in a temporary folder and runs a real `git commit`. Then it checks whether the commit blocked, and for some cases the block message on stderr.

The check prints one `FAIL` line for each failed case, then `all pass` or the failure count. It exits 1 on a failure.

The secrets in the fixtures are random strings shaped like a GitHub token. They match no live account.

## Cases that run without betterleaks

- **A binary with no betterleaks on `PATH`** must block. The binary scan never fails open on a missing scanner.
- **No `node` on `PATH`** must block, with a message that names `node 23.6 or later`. **A `node` that exits 1** must block too. Each of these `PATH` values holds a link to the git of the test, so the hook still runs.
- **An error in the binary scan** must block. A git shim fails the staged diff, and the real hook must report that it could not list the binaries. `GIT_EXEC_PATH` selects the shim because git prepends that directory to the hook's `PATH`.
- **700 allowlisted binaries with multibyte names** must allow. The list of git is longer than one pipe read, so a read ends inside a character.

## Binary scan

- An ordinary binary and a GIF must allow.
- A binary that holds a secret under the name `payload.dat` must block, and the message must name the file.
- A secret in a `.png` and in a `.pdf` must block. The default config exempts these extensions, so they block only because the hook scans a copy with a neutral name.
- Binaries with spaces, quotes, newlines, and a leading colon in their names must block. This checks NUL-delimited parsing and index-blob addressing.
- A binary named `0:a.dat` that holds a secret must block when a clean `a.dat` is staged too, because git reads `:0:a.dat` as stage 0 of `a.dat`.
- A staged binary secret must block after a clean worktree replacement, removal, or symlink replacement. A clean staged blob must allow despite a worktree secret or worktree removal.
- A path-only commit must allow when a staged binary secret is outside its temporary index. A subsequent commit of that binary must block.
- A binary secret must block on the first commit, with no `HEAD` yet.
- A failed blob export must block. A git shim fails only `git cat-file blob`.
- A binary above 100 MiB must block, including under an extension that betterleaks normally exempts. An explicit allowlist entry must still allow it.
- A modified tracked binary must allow, because `--diff-filter=A` covers added files only.
- `.agent-allow-secrets` must exempt a binary.

The fixtures hold a NUL byte. git then reports the blob as binary, which is the same test that betterleaks uses to skip the file, so the check exercises this match.

## Name rule

- One repo stages a file for each of the 40 secret names. The commit must block, and each name must appear in the message, so a rule that stops to match cannot pass on the exit code alone. Add a name to the `names` list when you change the `path` pattern in `conf/betterleaks.toml`.
- A second repo stages the same 40 names with binary content. The commit must block, and the message must list each name. `.env.example` and `id_rsa.pub` with binary content must allow.
- An anchored path rule in a repo config must block a binary, and an anchored `prefilter` must clear its name. A value fingerprint must clear a secret in a binary, but not its name.
- A `.jks` file must block when the global attributes file has `*.jks binary`.
- A path of about 960 bytes must allow for a clean binary, and block for a secret or a secret name. Such a path does not fit below a temporary folder on macOS.
- A token in `.env.schema` must block with a content rule, and not with `secret-filename`.
- The templates (`.env.example` and the others), `.env.schema`, ordinary files, `id_rsa.pub`, `server.crt`, and `notes.gpg` must allow.
- A repo with its own `.betterleaks.toml` or `.gitleaks.toml` keeps it, so the shipped name rule does not apply. betterleaks loads neither file by itself, so this checks that the hook passes it.

## Content scan

- A staged secret must block.
- Clean content, an empty commit, and an unstaged secret must allow.
- The message must name the rule, file, and line, and give the fingerprint. It must keep the secret value out, offer `.betterleaksignore`, and mark `.agent-allow-secrets` as the last resort, with the command that adds it to the exclude file of the repo.
- The fingerprint of the message must clear the value as a line in `.betterleaksignore`. A `file:rule:line` entry of betterleaks 1 must clear nothing.
- A name finding must show `(file name)`.
- Git config that changes the patch (`diff.noprefix`, `color.ui`, `diff.external`) must not hide a secret.
- The inspect command of the message must show a name finding, and the message must tell that a `betterleaks:allow` comment does not clear one.
- In a repo folder whose name holds `$v1`, `$(touch pwned)`, and a single quote, the inspect command and the exclude command of the message must work, and the name must not run as a command.

## Slow scans and signals

A shim replaces one betterleaks command in each of these cases, and the other commands run the real program.

- A content scan that reaches the cap must allow and give the warning. The shim catches `SIGTERM` and exits 1.
- A content scan that exits 126, as betterleaks 1 does for the new flags, or a `git diff` that fails, must allow and give a warning.
- A `betterleaks config path` that hangs must be stopped at the cap, and the shipped name rule must still block.
- `SIGINT`, `SIGTERM`, and `SIGHUP` during the binary scan must each remove the temporary folder with the blob copies.

## Commits that stage for themselves

- `git commit -am`, `git commit --all -m`, and `git commit -m wip app.py` must each block on a secret in a tracked file that is not staged. Git gives the hook the temporary index of these commits.
- The same repo must allow `git commit --allow-empty -m wip`, because the change is not part of that commit.

## Allowlist

- A path, a basename, and `AGENT_ALLOW_SECRETS` must each exempt a content finding. The basename case also clears the `secret-filename` finding on `config/prod.env`.
- A second file that is not in the list must still block.
