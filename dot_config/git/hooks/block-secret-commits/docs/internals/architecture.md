# block-secret-commits architecture

The parts of the hook and the order in which they run. [`implementation.md`](implementation.md) gives the reasons for the design.

## Steps of a run

[`dot_config/git/config`](../../../../config) sets the hook in `~/.config/git/config`, after `format-staged-files`, so the scan reads the index after that hook restages formatted files:

```ini
[hook "block-secret-commits"]
	event = pre-commit
	command = "command -v node >/dev/null || { echo '...' >&2; exit 1; }; NODE_COMPILE_CACHE=\"$HOME/.cache/node-compile-cache\" node \"$HOME/.config/git/hooks/block-secret-commits/main.ts\""
```

1. Git runs `main.ts` at the root of the worktree, which is the repo root of the hook.
2. It reads the allowlist from `.agent-allow-secrets` and `AGENT_ALLOW_SECRETS`, see [Overrides](../usage/overrides.md).
3. It asks `betterleaks config path` which config betterleaks would use. When the answer is `default`, or when no answer comes within 4 s, it passes the `.betterleaks.toml` or `.gitleaks.toml` of the repo root, else `conf/betterleaks.toml`, see [Per-repo configs](../usage/settings.md#per-repo-configs).
4. It runs the binary scan. When a binary blocks, the hook stops here.
5. It pipes `git diff --cached` into `betterleaks stdin --git-diff`, which scans the lines that the index adds to `HEAD`. betterleaks 2 has no `--staged`.
6. It removes the findings in allowlisted files and blocks on each finding that is left. To block, it writes the block message to stderr and exits 1, and git stops the commit.

A commit costs one Node start and the scans. A shell command that does not commit costs nothing. The [historical measurements](research.md#cost) predate the staged-blob export and are not timings of the current hook.

### The binary scan

git selects the newly added files that it cannot show as text. These are the files that the content scan skips. The hook scans them with `betterleaks fs`, which reads binary files.

The hook exports each staged blob to a temporary file with a neutral name. It does not read the working-tree file, which can differ from the staged blob or be absent.

The neutral name hides the real one, so a first scan checks the names. It reads the staged patch of a temporary git repository that stages each path with a line of text, see [The name of a binary](implementation.md#the-name-of-a-binary).

The default betterleaks config exempts image and font extensions from every rule, so a key in `logo.png` would scan clean under its own name. A binary above 100 MiB blocks unless allowlisted, to limit temporary disk use. See [The extension allowlist](implementation.md#the-extension-allowlist).

## Files

| File                          | Deployed to `~/.config/git/hooks/block-secret-commits/` | Role                                                |
| ----------------------------- | ------------------------------------------------------- | --------------------------------------------------- |
| `main.ts`                     | Yes                                                     | Both scans, block messages, and the git entry point |
| `conf/betterleaks.toml`       | Yes                                                     | The shipped betterleaks config                      |
| `README.md`, `docs/`, `test/` | No                                                      | Kept in the repo by `.chezmoiignore`                |
