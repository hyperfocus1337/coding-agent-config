# Overrides

Select the override by the check that blocked you. A content finding names a rule, a file, and a line, and the escape hatches of betterleaks cover it. A binary scan block names a path only. No betterleaks setting can exempt the content of a binary, so it needs the list of this hook.

| Override                                     | Content finding | Binary scan | Portable |
| -------------------------------------------- | --------------- | ----------- | -------- |
| 1. `.gitignore`                              | Yes             | Yes         | Yes      |
| 2. `betterleaks:allow`, `.betterleaksignore` | Yes             | Name only   | Yes      |
| 3. `.agent-allow-secrets`                    | Yes             | Yes         | No       |
| 4. `AGENT_ALLOW_SECRETS`                     | Yes             | Yes         | No       |

## 1. gitignore (preferred)

git does not stage a gitignored file, so neither check sees it. This is almost always the correct fix: a secret that must not be committed goes in `.gitignore`, and the hook stays silent. Use the other overrides only when you intend to commit a secret-shaped file or a binary file.

## 2. betterleaks escape hatches (a content finding)

These overrides are features of betterleaks, so they are portable. A teammate who scans the same repo without this hook gets the same result. A repo that already has a gitleaks config continues to work with no change.

- **Inline comment:** put a `betterleaks:allow` comment on the flagged line. `gitleaks:allow` also works. Use it for a value that looks like a secret but is not, such as a test fixture or a documented example key. It has no effect on a `secret-filename` finding, which is about the name and not about a line: use the ignore file for that.
- **Ignore file:** add the fingerprint from the block message to `.betterleaksignore` in the repo root, one per line. `.gitleaksignore` also works.
- **Custom rules:** put a `.betterleaks.toml` or `.gitleaks.toml` in the repo root, or set `BETTERLEAKS_CONFIG` to a shared config. See [Per-repo configs](settings.md#per-repo-configs) for what that turns off.

A fingerprint is `file:rule:line`, for example `app.py:generic-api-key:42`. The ignore file accepts only this exact form. It ignores a bare path, a `file:rule` pair, and a glob with no sign, see [the measurements](../internals/research.md#what-betterleaksignore-accepts).

One entry clears one secret on one line, so a file with five secrets needs five entries. The line number is part of the key: when you add a line above the secret, the entry stops to match and the commit blocks again. betterleaks 1.10.1 reports a `secret-filename` finding on line 0, for example `prod.env:secret-filename:0`, so that entry does not move. An older betterleaks reported line 1, and betterleaks 1.10.1 does not accept such an entry.

## 3. Per-repo allowlist file (a binary scan block)

Create a `.agent-allow-secrets` file in the repo root, with one file that you intend to commit on each line. An entry matches a repo-relative path or a bare basename. The hook ignores blank lines and lines that start with `#`. A `#` after a path is part of the entry, so put a comment on its own line:

```sh
# .agent-allow-secrets
# A keystore fixture that the binary scan blocks.
test/fixtures/keystore.p12
# A blob that betterleaks cannot clear.
build/assets.bin
# A bare basename: each file named .pgpass, in any folder.
.pgpass
```

The list is for you, the user of this hook. Keep it out of git with the exclude file of the repo, not with `.gitignore`, which the team shares. This line covers the allow files of both guards, and all worktrees share the exclude file:

```sh
echo '.agent-allow-*' >> "$(git rev-parse --path-format=absolute --git-path info/exclude)"
```

This list is the only override for the content of a binary, because that scan gives no stable fingerprint. When only the name of the binary caused the block, an entry such as `store.jks:secret-filename:0` in `.betterleaksignore` clears it too. See [Why this list exists at all](../internals/implementation.md#why-this-list-exists-at-all).

An entry exempts the file from every check, the content rules included. Only the listed files are exempt, and each other file still blocks.

For a content finding, this list is the last resort, because nobody without this hook sees the exemption. One case still needs it: a `secret-filename` finding that you want to clear by bare basename in many folders. No fingerprint can express that.

## 4. Environment variable

Set `AGENT_ALLOW_SECRETS` to the files to exempt, separated by whitespace or colons. It uses the same path or basename match and covers the same checks:

```sh
AGENT_ALLOW_SECRETS=test/fixtures/keystore.p12:.pgpass
```

Use it for a one-time or session-scoped exemption that leaves no trace in the repo.
