# inspect

These scripts check the deployed state and real agent sessions, not the source files in this repository. The checks of the source files are in [`scripts/check/`](../check/README.md).

## stale

Reports leftover files after a rename or a move in each directory that chezmoi manages directly under an agent home: `~/.claude/`, `~/.codex/`, `~/.pi/agent/`, or `~/.omp/agent/`. Today that is `~/.claude/{commands,hooks,rules,skills}`, `~/.codex/hooks`, and `~/.pi/agent/extensions`. The script reads the directories from `chezmoi managed`, so a new directory in `dot_claude/` or `dot_pi/agent/` is scanned without an edit. The agent homes are listed in [`stale-homes.txt`](stale-homes.txt), so a new agent home needs one line there.

The script never scans an agent home itself, or the whole home directory. A home holds runtime state that chezmoi does not manage, such as `auth.json`, `sessions/`, and sqlite databases, and `clean-stale` would offer it for deletion. [`stale.sh`](stale.sh) reads only, unless you pass `--delete`.

### What counts as stale

| Check                                                                                                         | Why the path is left behind                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A path in one of those directories that `chezmoi unmanaged` lists                                             | `chezmoi apply` writes the new path but never deletes the old one, so a rename in `dot_claude/` deploys twice. A path that `.chezmoiignore` covers is not listed. |
| An empty directory in one of those directories, in `dot_claude/` or in the deployed copy                      | The files moved out, the directory stayed.                                                                                                                        |
| A `dir` in [`skills.json`](../../dot_claude/skills/install-skills/references/skills.json) that does not exist | The catalog row still points at the directory's old path.                                                                                                         |

The first two checks skip the paths that a channel other than chezmoi owns, and every path under them, so they are not reported as stale:

- the paths in [`stale-owned.txt`](stale-owned.txt), such as `~/.claude/skills/synced/`, which Claude Code writes, and the pi extension that `cmux hooks pi install` writes
- the skills that `apm.yml` installs, read with `yq` from `dependencies.apm` (a `skills:` subset if the entry has one, else the last segment of the `git:` ref)

To skip a new path that another tool writes, add a line to `stale-owned.txt`.

### Running it

```bash
just stale
```

Exit code 0 means no stale paths. Exit code 1 means the report lists at least one, so the recipe also works as a lint gate. Set `HOME` to scan a different deployed copy, for example a test tree with a planted leftover:

```bash
HOME=/tmp/fakehome scripts/inspect/stale.sh
```

### Why a script and not a chezmoi feature

chezmoi has three related features, and none covers the whole job:

- `chezmoi unmanaged` is the report for the first check, and the script calls it. It does not know which unmanaged paths another channel owns, so the script filters out the APM skills and the paths in `stale-owned.txt`.
- The `exact_` directory prefix makes `chezmoi apply` delete unmanaged entries itself, and it keeps entries from `.chezmoiignore`. It is not recursive: every subdirectory to prune needs its own `exact_`, so every directory under `dot_claude/skills` and `dot_claude/commands` would be renamed, and the APM skill names would be duplicated into `.chezmoiignore`.
- `.chezmoiremove` deletes listed targets on apply. It needs the old path written by hand after each rename, so it detects nothing.

Empty source directories and stale catalog rows have no chezmoi equivalent.

### Deleting the stale paths

```bash
just clean-stale
```

This runs the same report, then asks once before it removes every path from the first two sections with `rm -rf`. It exits 0 after the removal and 1 on abort. Read the report before you answer `y`: a file you added by hand in a scanned directory and never tracked in the repo also shows up in the first check. The third section (catalog rows) is never deleted; edit `skills.json` by hand.

On the host, `just clean-stale-all` runs `clean-stale` locally, then inside the devcontainer with its own report and prompt. The devcontainer run starts even when the local run exits 1.

## hooks-e2e

`just hooks-e2e` runs [`hooks-e2e.sh`](hooks-e2e.sh). It starts one real interactive Claude Code session in code mode, with the deployed `~/.claude` settings and hooks, and checks the block-end format of `format-code`:

1. Each call inside a `REPL` block has a `tool_use_id` that starts with `repl_`. Anthropic does not document this prefix, and `format-code` uses it to wait for the block end.
2. An edit after a write in the same block does not fail.
3. The file ends formatted, with the last edit in it.

Run it after a Claude Code upgrade. It takes about 25 s and spends tokens. A failed run keeps its test repository under `~/.cache/hooks-e2e/`, its pty log, and its transcript, and prints their paths.

[`nested-claude.py`](nested-claude.py) drives the session in a pty until the transcript shows `end_turn`. Use it for other end-to-end hook tests too: its docstring lists the arguments, the environment variables, and the dialogs and variables that block a nested session.

## hooks-perf

`just hooks-perf` runs [`hooks-perf.ts`](hooks-perf.ts). It replays the tool calls of the Claude Code transcripts in `~/.claude/projects/` through each TypeScript hook and writes the run times to [`docs/hooks/performance/`](../../docs/hooks/performance/README.md). It takes hours. `just hooks-perf-render` writes the docs again from the last results in seconds.
