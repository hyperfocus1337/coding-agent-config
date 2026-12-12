# Testing the bootstrap

[`bootstrap.sh`](../bootstrap.sh) has no test of its own. This file lists the checks that exist, and what no check covers. [implementation.md](implementation.md) gives how the script works.

## Checks

| Check                                  | Covers                                                                                                                                                | Needs           |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| `just lint-shell` and `just fmt-check` | shellcheck and shfmt on each script in `scripts` and `templates`, which includes `bootstrap.sh`.                                                      | Nothing         |
| `just cloud-tools-check`               | The mise steps: an install of [`mise.toml`](../tools/mise.toml) in locked mode, in amd64 and arm64 containers that block the hosts the cloud refuses. | Docker          |
| A run in a clean container             | The whole script. Use a Debian or Ubuntu container with `CLAUDE_CODE_REMOTE=true`, to find missing dependencies before a live session does.           | Docker          |
| A run in a cloud session               | The whole script on the real platform, as a second run that skips what is in place.                                                                   | A cloud session |

[`scripts/cloud/check.sh`](../../../scripts/cloud/check.sh), the script of `just cloud-tools-check`, has a copy of the mise steps of `bootstrap.sh`. Change both together. Run it after a change to those steps, to `mise.toml`, or to `mise.lock`, and before you push: every cloud session fetches these files from `main`.

To run the bootstrap in a cloud session, use the local copy. When you turned the guard on in the session, dcg blocks the `curl ... | bash` form of the hook command (rule `heredoc.posix:pipeline-consumer`).

```bash
bash ~/coding-agent-config/templates/web/bootstrap.sh
```

To also test the exit status of the setup script, set `BOOTSTRAP_STRICT=1` for that run. The script then exits 1 when it printed a warning.

## What no check covers

- **The steps outside mise.** No automated check runs the prerequisite installs, the clone and second run, `chezmoi apply`, the context7 registration, or the APM report. Only a run of the whole script covers them.
- **The hook.** The `curl ... | bash` command of the `SessionStart` hook runs only at the start of a real cloud session.
- **The first run in a new container.** A run in a cloud session is a second run, so it does not install the tools again.

When `bootstrap.sh` gets a test script, put it in `templates/web/test/`, and document its cases and how to run them in this file.
