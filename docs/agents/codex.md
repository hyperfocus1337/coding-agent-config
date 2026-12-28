# Claude Code configuration in Codex

A [Codex CLI](https://developers.openai.com/codex/cli) session loads the user-scope configuration from this repository's single copy: `~/.claude/skills`, the scripts in `~/.claude/hooks`, and `CLAUDE.md` with the rules in `~/.claude/rules/`. Symlinks, one hooks file, one wrapper script, and one chezmoi template do it. No hook script or rule moves or changes. The Codex-only `claude-command` skill reads a selected Claude command on demand. Written against Codex CLI 0.160.1.

## Resource overview

| Resource                    | How Codex loads it                                                                           | Where                                                                                        |
| --------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Skills                      | its native user skills directory, a chezmoi symlink `~/.agents/skills` to `~/.claude/skills` | [`dot_agents/symlink_skills`](../../dot_agents/symlink_skills)                               |
| Hooks                       | `~/.codex/hooks.json`, which calls the scripts in `~/.claude/hooks/`                         | [`dot_codex/modify_hooks.json`](../../dot_codex/modify_hooks.json)                           |
| File hooks on `apply_patch` | a wrapper that runs a file hook once per patched file                                        | [`dot_codex/hooks/apply-patch.ts`](../../dot_codex/hooks/apply-patch.ts)                     |
| `CLAUDE.md` and rules       | `~/.codex/AGENTS.md`, rendered from `CLAUDE.md` and every rule                               | [`dot_codex/AGENTS.md.tmpl`](../../dot_codex/AGENTS.md.tmpl)                                 |
| Commands                    | an explicit-only adapter skill in `~/.codex/skills/claude-command/`                          | [`dot_codex/skills/claude-command/SKILL.md`](../../dot_codex/skills/claude-command/SKILL.md) |

## Skills

`dot_agents/symlink_skills` holds `../.claude/skills`, a path relative to the link. Codex follows the link and registers every `SKILL.md` unchanged. In the TUI, type `$` to pick a skill. This repository has the same link at project scope: `.agents/skills` points to `.claude/skills`, so Codex loads the project skills from one copy.

Codex scans subdirectories and has no exclude setting, so it also lists `~/.claude/skills/synced/`, the claude.ai cache Claude Code keeps per organisation, once per organisation. A `[[skills.config]]` entry with `enabled = false` disables one exact `SKILL.md` path, not a directory, so the duplicates are accepted. pi also reads `~/.agents/skills`, but it drops a skill it already loaded through another path, so pi shows no duplicates.

### Claude commands in Codex

Type `$claude-command git:commit:single` or `$claude-command /git:changelog week`. The adapter reads only the selected file from `~/.claude/commands`, preserves its arguments, runs its shell context blocks, and maps Claude tool names to Codex actions. Nested command invocations use the same lookup. It stops if a required capability is unavailable or a routing cycle occurs.

chezmoi deploys the adapter from `dot_codex/skills/claude-command/` to `~/.codex/skills/claude-command/`, which Codex scans natively. It does not enter the shared `~/.agents/skills` directory. `agents/openai.yaml` disables implicit invocation. Claude tool permissions do not become Codex permissions, and adaptation is performed by the model, not by a Claude command parser. Individual commands do not appear as slash-menu entries.

The lookup code lives in the skill's `scripts/read-command.py`. Run `python3 dot_codex/skills/claude-command/test/read-command.py` from the repository root to check command-name validation, argument count, missing files, symlink escapes, and the explicit-only policy.

## Instructions

Codex reads `~/.codex/AGENTS.md` in every session and `AGENTS.md` files from the repository root down to the working directory. It follows symlinks for both. It has no rules directory and does not open files that an instruction file links to.

- **User scope.** chezmoi renders `dot_codex/AGENTS.md.tmpl` to `~/.codex/AGENTS.md`: `CLAUDE.md`, then each rule in `dot_claude/rules/` except `README.md`. A new rule file needs no template change. A rule with frontmatter is skipped, because Codex has no counterpart to `paths:` scoping. A rule edit reaches Codex on the next `just chezmoi`. The output is 4.4 KB; Codex's default limit is 32 KiB (`project_doc_max_bytes`).

Some lines in `tools.md` name things Codex does not have: the Grep and Glob tools, LSP, and Context7. Codex skips them.

## Hooks

Codex sends Claude's hook payload with Claude's tool name `Bash`, so the scripts run unchanged. `hooks.json` has the same entries as the `hooks` block in [`dot_claude/modify_private_settings.json.tmpl`](../../dot_claude/modify_private_settings.json.tmpl):

| Event          | Matcher       | Hooks                                                                                   |
| -------------- | ------------- | --------------------------------------------------------------------------------------- |
| `SessionStart` |               | the check for `node`, `track-session-changes`                                           |
| `PreToolUse`   | `Bash`        | dcg, `enforce-cli-tools`, `track-session-changes`                                       |
| `PreToolUse`   | `apply_patch` | `track-session-changes`                                                                 |
| `PostToolUse`  | `Bash`        | `format-code`, and `track-session-changes` then `lint-prose` in one entry               |
| `PostToolUse`  | `apply_patch` | `format-code` and `lint-prose` through `apply-patch.ts`, and `track-session-changes`    |
| `Stop`         |               | `lint-code`, `type-check-code`; Codex sends `stop_hook_active`, so the loop guard works |

Codex also has hooks that Claude Code does not need. They run [`hooks/agent-state.sh`](../../dot_codex/hooks/agent-state.sh), which publishes the state of the session for the coding-agent-sandbox launcher, as the Pi extension [`agent-state`](../../dot_pi/agent/extensions/agent-state/README.md) does. The launcher holds the Mac awake while Codex works, and keeps the session id for a reopened Herdr tab. Claude Code needs no hook, because the launcher reads its `~/.claude/sessions/<pid>.json`. Outside the launcher, the script does nothing.

| Event               | `agent-state.sh` writes                        |
| ------------------- | ---------------------------------------------- |
| `UserPromptSubmit`  | `working`, and the session id from the payload |
| `Stop`, `Interrupt` | `idle`                                         |
| `SessionEnd`        | removes both files                             |

Codex has no `PostToolUseFailure` event, and does not need one for Bash: a command that exits non-zero is a successful tool result, so `PostToolUse` fires and the file hooks run (Codex 0.163.0 source, `tools/registry.rs`). A failed `apply_patch` gets no `PostToolUse`.

### Other handlers

`dot_codex/modify_hooks.json` is a chezmoi modify script. On each apply, it replaces `~/.codex/hooks.json` with the entries above, so a handler that another tool added to the file goes.

### `apply_patch`

Codex edits files through `apply_patch`. Its payload holds the patch text in `tool_input.command` and has no `tool_input.file_path`. Without the wrapper, the file hooks take their Bash branch, which formats markdown only. `apply-patch.ts <command.ts>` reads the `*** Add File:`, `*** Update File:`, and `*** Move to:` lines, runs the hook once per file with a `Write` payload, and exits with the highest exit code. An exit code of 2 reaches the model, as under Claude Code.

### Trust

Codex runs a hook only after you trust it. Open the Codex TUI once on the host and once in the sandbox, because each has its own `~/.codex`, and trust the hooks. The trust hash covers the entry in `hooks.json`, not the script: edit a script without new trust, but trust again after a change to a command, matcher, timeout, or `onFailure`. Until then, Codex runs neither the old nor the changed entry in a new session. The TUI asks at its start, `codex exec` does not (Codex 0.177.4).

## Not loaded

- **Native Claude slash commands.** The adapter above provides explicit access, not Claude's slash-command parser or individual command-picker entries. Codex's plugin importer turns a Claude command into a skill only when the body has no `$ARGUMENTS` and no `` !`cmd` `` span.
- **Rules with `paths:` scoping.** Codex has no counterpart. The template skips them.

## Checks

- `codex debug prompt-input hi` prints the prompt Codex sends, with the skill list and the `AGENTS.md` text, and does not start a model turn.
- `codex exec --dangerously-bypass-hook-trust -s danger-full-access '<prompt>' </dev/null` runs one turn with every enabled hook, trusted or not. Without `</dev/null`, `codex exec` waits for stdin until its timeout.
- `hooks/list` on `codex app-server` returns each hook's `currentHash` and `trustStatus`.

### Codex's own sandbox

Codex can run its commands in a sandbox of its own, inside the sandbox of Docker Sandboxes. In the former devcontainer, its default `workspace-write` mode could not write files: `apply_patch` failed with `Failed to write file`, and `-s danger-full-access` worked. In the sandbox of Docker Sandboxes, `codex sandbox` of Codex 0.180.0 starts and can write in the workspace (checked on 2026-12-28). `apply_patch` was not checked there.

## Settings

### Persistent defaults

`dot_codex/modify_private_config.toml` is a chezmoi modify script for `~/.codex/config.toml`. It sets `model`, `model_reasoning_effort`, `web_search = "live"`, `features.memories`, and the Context7 MCP server in `mcp_servers.context7`.

Codex also writes to the file: a trust prompt adds a `projects` entry, hook trust adds a `hooks.state` entry, and the TUI adds `tui` keys. The script merges the repository keys over the current file: a repository key wins, and a key the repository leaves out stays. Tables merge key by key, and a repository array replaces the current one. To keep a `/model` change, add it to the script; the next apply resets it otherwise.

### Launch overrides

Launch with `codex`, without `--search`. Live web search is a top-level setting in the file, not a launch override. Put persistent `-c` overrides in the same file and `--enable NAME` or `--disable NAME` values in `[features]` as `NAME = true` or `NAME = false`. These launch flags prevent use of the shared background server and make Codex use embedded mode instead. See the [official configuration documentation](https://learn.chatgpt.com/docs/config-file/config-basic).

### Merge implementation

The script is Python with [tomlkit](https://github.com/python-poetry/tomlkit), run through `uv run --script`, so it needs `uv` on `PATH` on the host and in the sandbox. tomlkit edits the file in place: comments, key and table order, and string quoting stay, and a value already equal to the repository value is not rewritten. A parser that serializes the whole file again, such as `yq`, can drop comments and move tables. The `private_` attribute keeps the file at mode 0600, as Codex writes it. If the script fails, `chezmoi apply` stops and does not change the file.

### Context7 API key

The script sets `http_headers_helper` in `[mcp_servers.context7]` to `~/.config/context7/headers`. Codex runs that helper at each connect, and the helper prints the `Authorization: Bearer` header with the key from the `CONTEXT7_API_KEY=` line in `.env` at the repository root. So `~/.codex/config.toml` holds no key, and neither does its backup or `chezmoi diff`. The script removes an `http_headers` table with a literal key from an earlier version. Claude Code uses the same helper as a `headersHelper`.

The script removes the `command`, `args`, and `env` keys of the earlier local `npx` server, and moves a key from `env` to the header.

## Out of scope

Other MCP servers, subagents, and plugins.
