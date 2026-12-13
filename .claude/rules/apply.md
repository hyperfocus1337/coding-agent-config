### Apply

This repository is a chezmoi source directory. The host, the sandbox of Docker Sandboxes (`coding-agent-sandbox`), and a cloud session each have their own home directory, and each needs its own apply.

After a task that edits a `dot_*/` directory, such as `dot_claude/` or `dot_config/`, succeeds, apply the source state before you report:

1. Find where you run. You are in a cloud session if `CLAUDE_CODE_REMOTE` is `true`. You are in the sandbox if `SANDBOX_VM_ID` is set. Otherwise you are on the host.
2. In a cloud session, run `just chezmoi`. The session cannot reach the host or the sandbox, so tell the user to apply there after they pull the change.
3. In the sandbox, run `just chezmoi`. The sandbox cannot reach the host home directory, so tell the user to run `just chezmoi` on the host.
4. On the host, run `just chezmoi-all`. This applies to the host, then runs `just chezmoi-sandbox`. If that part reports that the sandbox does not run, the host has the change: report that the sandbox did not get it.

To preview an apply, run `just chezmoi-diff <target>`. A bare `chezmoi` command fails in the sandbox, because it has no source directory there.

Do not apply after a failed task. Report the failure instead.
