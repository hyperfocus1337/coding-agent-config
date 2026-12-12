### Apply

This repository is a chezmoi source directory. The host, the devcontainer (`coding-agent-sandbox-devcontainer`), and a cloud session each have their own home directory, and each needs its own apply.

After a task that edits a `dot_*/` directory, such as `dot_claude/` or `dot_config/`, succeeds, apply the source state before you report:

1. Find where you run. You are in a cloud session if `CLAUDE_CODE_REMOTE` is `true`. You are in the devcontainer if `/.dockerenv` exists or `DEVCONTAINER` is set. Otherwise you are on the host.
2. In a cloud session, run `just chezmoi`. The session cannot reach the host or the devcontainer, so tell the user to apply there after they pull the change.
3. In the devcontainer, run `just chezmoi`. The devcontainer cannot reach the host home directory, so tell the user to run `just chezmoi` on the host.
4. On the host, run `docker ps -q --filter name=coding-agent-sandbox-devcontainer`. If it prints a container ID, run `just chezmoi-all`. This applies to the host, then runs `just chezmoi-devcontainer`. If it prints nothing, run `just chezmoi` and report that the devcontainer did not get the change.

To preview an apply, run `just chezmoi-diff <target>`. A bare `chezmoi` command fails in the devcontainer, because it has no source directory there.

Do not apply after a failed task. Report the failure instead.
