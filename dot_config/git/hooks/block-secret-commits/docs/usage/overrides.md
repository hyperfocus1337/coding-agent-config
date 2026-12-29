# Overrides

Select the override by the check that blocked you. A content finding names a rule, a file, and a line, and the escape hatches of betterleaks cover it. A binary scan block names a path only, so the list of this hook is the easiest override for it.

| Override                                     | Content finding | Binary scan | Portable |
| -------------------------------------------- | --------------- | ----------- | -------- |
| 1. `.gitignore`                              | Yes             | Yes         | Yes      |
| 2. `betterleaks:allow`, `.betterleaksignore` | Secret values   | Values      | Yes      |
| 3. `.agent-allow-secrets`                    | Yes             | Yes         | No       |
| 4. `AGENT_ALLOW_SECRETS`                     | Yes             | Yes         | No       |

## 1. gitignore (preferred)

git does not stage a gitignored file, so neither check sees it. This is almost always the correct fix: a secret that must not be committed goes in `.gitignore`, and the hook stays silent. Use the other overrides only when you intend to commit a secret-shaped file or a binary file.

## 2. betterleaks escape hatches (a content finding)

These overrides are features of betterleaks, so they are portable. A teammate who scans the same repo without this hook can use the same files, with `--config` and `--ignore-file`: betterleaks 2 loads neither by itself.

- **Inline comment:** put a `betterleaks:allow` comment on the flagged line. `gitleaks:allow` also works. Use it for a value that looks like a secret but is not, such as a test fixture or a documented example key. It has no effect on a `secret-filename` finding, which is about the name and not about a line: use [the allowlist file](#3-per-repo-allowlist-file-a-binary-scan-block) for that.
- **Ignore file:** add the fingerprint from the block message to `.betterleaksignore` in the repo root, one per line. The hook does not read `.gitleaksignore`.
- **Custom rules:** put a `.betterleaks.toml` or `.gitleaks.toml` in the repo root, or set `BETTERLEAKS_CONFIG` to a shared config. betterleaks 2 rejects the gitleaks fields, such as `[allowlist]`, and the hook then warns that it scanned nothing. The [migration guide](https://github.com/betterleaks/betterleaks/blob/main/docs/v2_migration.md#configuration-changes) names the replacements. See [Per-repo configs](settings.md#per-repo-configs) for what that turns off.

A fingerprint is the SHA-256 of the secret value, as 64 hexadecimal characters. betterleaks ignores each other line with a warning that the hook does not show. This includes the `file:rule:line` form of betterleaks 1, so replace such an entry with the fingerprint from a new block message.

One entry clears one value in each file and on each line, also in a binary. So an entry stays valid when you move the line, and it does not clear another secret on the same line. Do not add a fingerprint of a real secret: a person who has the file can test guesses against it.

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

This list is the only override for a file name, because a name finding has no fingerprint. It is also the only one for a binary that the hook cannot scan. See [Why this list exists at all](../internals/implementation.md#why-this-list-exists-at-all).

An entry exempts the file from every check, the content rules included. Only the listed files are exempt, and each other file still blocks.

For a content finding, this list is the last resort, because nobody without this hook sees the exemption. A `secret-filename` finding still needs it, unless the repo has its own config with a `prefilter` for that path.

## 4. Environment variable

Set `AGENT_ALLOW_SECRETS` to the files to exempt, separated by whitespace or colons. It uses the same path or basename match and covers the same checks:

```sh
AGENT_ALLOW_SECRETS=test/fixtures/keystore.p12:.pgpass
```

Use it for a one-time or session-scoped exemption that leaves no trace in the repo.
