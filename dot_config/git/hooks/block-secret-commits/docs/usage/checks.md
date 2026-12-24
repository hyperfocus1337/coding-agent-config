# What block-secret-commits checks

## Commit only, not `git add`

The hook does not block a `git add` that stages a secret. It blocks the commit that would include it, so the secret does not reach a commit.

## Staged files only

Both checks read the index that git is about to commit, so they see only what the commit would add. For `git commit -a` and `git commit <path>`, git builds a temporary index and sets `GIT_INDEX_FILE` before the hook runs, so the checks see the files that these commits take. A secret-shaped file that is untracked in the working tree does not block an unrelated commit. It blocks the commit that stages it.

## Secret values and secret file names

The betterleaks scan blocks on two kinds of finding, and the block message tells which kind it is:

- **A content rule** matched a secret value on a line, for example `generic-api-key` or `github-pat`.
- **The `secret-filename` rule** matched the file name alone.

A content rule matches secret _values_, so it cannot flag a `.pgpass` or a `.netrc`. These files hold a human-chosen password with no entropy and no vendor prefix. The name rule closes this gap, see [the measurements](../internals/research.md#why-the-name-rule-earns-its-place).

The name rule matches each file name that ends in `.env`, not only `.env`, so `prod.env` and `config/production.env` block. Template names are exempt in both spellings: `.env.example` and `example.env` commit freely, and so do `.sample`, `.template`, and `.dist`. Encrypted files (`*.gpg`, `*.pgp`) and public keys (`id_rsa.pub`, `*.crt`) do not match, because a commit of these files is a normal workflow.

## Binary files

betterleaks cannot read a binary blob in git mode, so a keystore, a key bundle, or a database dump would reach the commit unread. The binary scan closes this gap for newly added binary files. An ordinary image, font, or archive commits freely. A binary that holds a secret blocks, also under a neutral name such as `payload.dat`, which no file-name rule matches.

A modified tracked binary is not checked. It was checked when it was first added, and an update to a committed image is routine. As a result, the hook does not see a secret that you put into a binary that git already tracks.

## `git commit --amend`

`--amend` with an empty index rewrites content that is already in `HEAD`, and a staged scan does not read that content. The first commit of that content was scanned, so the gap matters only for a commit from before this hook.
