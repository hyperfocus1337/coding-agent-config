# Test and troubleshoot the cloud scripts

For a failed setup, start with [troubleshooting](#troubleshooting).

Run the shared checks from the root of this repository. Then test the [Codex Cloud](#codex-cloud) or [Claude Code](#claude-code) entry point that changed. Test both when you change the shared tools or skill manifest.

## Shared checks

```bash
just lint-shell
just fmt-check
just check-changed
bash templates/bootstrap/test/tools.sh
bash dot_claude/skills/install-bootstrap/test/test.sh
```

ShellCheck and shfmt cover both scripts. `just check-changed` checks the files you edited, including prose and formatting.

The link test checks new links, stale mise links, and existing files and custom links on two runs. The settings test checks that repeated merges preserve other hooks and add the bootstrap hook only once.

After a change to the mise installation steps, tool pins, or locks, run this check with Docker before you push.

```bash
just cloud-tools-check
```

[`scripts/cloud/check.sh`](../../../scripts/cloud/check.sh) installs the locked tools in Linux amd64 and arm64 containers. It blocks four lookup hosts to reproduce the Claude Code network restrictions. It runs [the shared installer](../lib/bootstrap.sh) in strict mode and tests the executables on `PATH`. The two platforms use the same [tool list](../tools/mise.toml), but each has its own network policy and setup steps.

## Codex Cloud

### Check a clean install and a second run

Use a fresh setup environment with the [checkout and network settings](../README.md#codex-cloud-in-chatgpt). A machine with all the tools installed skips `mise install`. Only a clean install tests whether aube can fetch the [Sigstore trust data](research.md#npm-provenance-and-sigstore).

Run the install command twice. Check the exit status after each run. Both runs must exit 0. The second run should reuse the tools and refresh the APM skills.

```bash
bash /workspace/coding-agent-config/templates/bootstrap/codex.sh
```

The installer prints tool versions and checks each skill in the manifest. If it stops, fix the first failure in the setup log and run the command again.

### Check the adapters

Run these checks in the setup environment. They exercise command lookup, hook registration, launcher state, and the conversion of a Codex patch to file events.

```bash
set -e
cd /workspace/coding-agent-config
python3 dot_codex/skills/claude-command/test/read-command.py
bash dot_codex/hooks/test/modify-hooks-json.sh
bash dot_codex/hooks/test/agent-state.sh
node dot_codex/hooks/test/apply-patch.ts
```

### Check a published snapshot

Start a new task from the published version. Before you run any installer, check that the task restored the files and can find the tools.

```bash
set -eo pipefail
cd /workspace/coding-agent-config
test -s ~/.codex/AGENTS.md
test -s ~/.agents/skills/atdd/SKILL.md
test -s ~/.agents/skills/terraform-skill/SKILL.md
test -s ~/.codex/skills/claude-command/SKILL.md
jq -e '.hooks.PreToolUse and .hooks.PostToolUse' ~/.codex/hooks.json
mise -C templates/bootstrap/tools ls --missing --json | jq -e 'length == 0'
pnpm --version
oxfmt --version
```

Expect both jq checks to print `true`. Check that Codex lists the shared skills and the `claude-command` adapter. Review hook trust if Codex prompts you.

To test automatic formatting, ask Codex to use `apply_patch` to add `const result={a:1,b:2}` to a disposable JavaScript file in the workspace. Check that the hook adds spaces around `=` and after each colon. The formatter skips files under `/tmp`.

## Claude Code

### Check the hook

Open a repository with the [startup hook](implementation.md#the-hook) in a new Claude Code cloud session. Check the startup output for `Bootstrap complete` and any `WARN:` lines. Only a real session exercises the download from the hook and the handoff of its output to Claude Code.

### Check the setup script

For a first install, use the [setup script](../README.md#run-the-bootstrap-before-claude-code-starts) in a fresh Claude Code environment. In a running Claude Code cloud session, use the local copy to test a second run. The script resets the separate clone at `~/coding-agent-config` to `origin/main`.

```bash
BOOTSTRAP_STRICT=1 bash ~/coding-agent-config/templates/bootstrap/claude.sh
```

Strict mode makes a warning fail the setup after the last step. The hook normally passes warnings to the agent and exits 0. See [warnings and exit status](implementation.md#warnings-and-exit-status) for how the two callers report failures.

Use the local copy for repeat runs. When the guard is on, dcg can block the hook's `curl ... | bash` form. Check the APM marker and Context7 registration in the session.

```bash
set -e
test ! -e ~/.apm/install-failed
claude mcp get context7
```

## Troubleshooting

| Symptom                                                  | What to check                                                                                                                                                                  |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Codex setup fails while verifying npm packages           | If the log shows a 403 for `tuf-repo-cdn.sigstore.dev`, check the [network settings](../README.md#codex-cloud-in-chatgpt). Save them before retrying setup.                    |
| A new Codex task still has old files                     | Check the revision used for setup. Refresh the checkout, rerun setup, publish, and test in a new task.                                                                         |
| Claude Code starts despite a setup failure               | Read `~/.claude/environment-manager/setup-script-failed` for the end of the setup log. Look for the first error or `WARN:` line in the full log.                               |
| Claude Code reports a missing tool                       | Run `mise -C ~/coding-agent-config/templates/bootstrap/tools ls --missing` in the session and check the install log for that tool.                                             |
| APM skills are missing or `~/.apm/install-failed` exists | Fix the APM error first. Rerun setup in Codex. In Claude Code, run `bash ~/coding-agent-config/scripts/extensions/apm/install.sh` because chezmoi skips an unchanged manifest. |
