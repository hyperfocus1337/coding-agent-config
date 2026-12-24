# cloud

Claude Code and Codex Cloud share [the same CLI tools](../../templates/bootstrap/docs/environment.md#installed-tools). `bump.sh` updates [`mise.toml`](../../templates/bootstrap/tools/mise.toml) and [`mise.lock`](../../templates/bootstrap/tools/mise.lock), and `check.sh` tests them in Docker. [GitHub Actions](../../.github/workflows/bootstrap.yml) runs `check.sh`, so you do not need Docker on your machine.

| Script                 | Recipe                   | Does                                                                                                                                                                                                                                                                                                      |
| ---------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`check.sh`](check.sh) | `just bootstrap-test`    | Runs fresh and repeat installs for both agents in a native Docker container. See [integration tests](../../templates/bootstrap/docs/testing.md#docker-integration).                                                                                                                                       |
| [`check.sh`](check.sh) | `just cloud-tools-check` | Installs `mise.toml` in locked mode in amd64 and arm64 containers with the Claude Code network restrictions on release lookups. It runs the [shared installer](../../templates/bootstrap/lib/bootstrap.sh) and checks the tools on `PATH`. Give a platform, such as `linux/arm64`, to test only that one. |
| [`bump.sh`](bump.sh)   | `just cloud-tools-bump`  | Sets chezmoi and each pin that the host mise config also has, under any backend, to the host versions. Then it locks for both Linux platforms and macos-arm64 in the newest lockfile format (`mise lock --upgrade`). It stops when the pins already match. You commit the change and open a pull request. |

See [`templates/bootstrap/docs/implementation.md`](../../templates/bootstrap/docs/implementation.md#cli-tools-install-with-mise-in-locked-mode) for why the cloud install uses locked mode.

## Change the pins

- chezmoi and every tool that the host mise config also pins (dcg, rumdl, tflint, oxfmt, and typescript) follow the host versions. Run `just cloud-tools-bump`, which copies the host pins to `mise.toml` and locks. Then commit `mise.toml`, `mise.lock`, and `.mise/locks/`. The monthly `mise-bump` script in the chezmoi dotfiles repository reminds you when it bumps dcg.
- For another tool, edit `mise.toml`, run `mise lock --platform linux-x64,linux-arm64,macos-arm64` in the `templates/bootstrap/tools` folder, and commit `mise.lock` and `.mise/locks/`.

Push the pins as a pull request and merge it after the `Cloud bootstrap` workflow passes. Claude Code fetches `main` at session start, so a direct push to `main` gives untested pins to new sessions. For Codex Cloud, [refresh and publish the environment](../../templates/bootstrap/README.md#codex-cloud-in-chatgpt) to use the new pins. `mise lock` writes a `uv.lock` for each `pypi:` tool, and needs the uv version that `mise.toml` pins on the machine that locks.

The `cloud-pins` script in `.chezmoiscripts` runs `bump.sh` at an apply on macOS when a cloud pin differs from the host. With uncommitted changes in `templates/bootstrap` it only prints the pins that differ.
