# cloud

Claude Code and Codex Cloud share [the same CLI tools](../../templates/bootstrap/docs/environment.md#installed-tools). Both maintenance scripts below use Docker to check [`mise.toml`](../../templates/bootstrap/tools/mise.toml) and [`mise.lock`](../../templates/bootstrap/tools/mise.lock).

| Script                 | Recipe                   | Does                                                                                                                                                                                                                                                                                                           |
| ---------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`check.sh`](check.sh) | `just bootstrap-test`    | Runs fresh and repeat installs for both agents in a native Docker container. See [integration tests](../../templates/bootstrap/docs/testing.md#docker-integration).                                                                                                                                            |
| [`check.sh`](check.sh) | `just cloud-tools-check` | Installs `mise.toml` in locked mode in amd64 and arm64 containers with the Claude Code network restrictions on release lookups. It runs the [shared installer](../../templates/bootstrap/lib/bootstrap.sh) and checks the tools on `PATH`.                                                                     |
| [`bump.sh`](bump.sh)   | `just cloud-tools-bump`  | Sets chezmoi and each pin that the host mise config also has, under any backend, to the host versions. Then it locks for both Linux platforms and macos-arm64 in the newest lockfile format (`mise lock --upgrade`) and runs `check.sh`. It stops when the pins already match. You commit and push the change. |

See [`templates/bootstrap/docs/implementation.md`](../../templates/bootstrap/docs/implementation.md#cli-tools-install-with-mise-in-locked-mode) for why the cloud install uses locked mode.

## Change the pins

- chezmoi and every tool that the host mise config also pins (dcg, rumdl, tflint, oxfmt, and typescript) follow the host versions. Run `just cloud-tools-bump`, which copies the host pins to `mise.toml`, locks, and runs `just cloud-tools-check`. Then commit `mise.toml`, `mise.lock`, and `.mise/locks/`, and push. The monthly `mise-bump` script in the chezmoi dotfiles repository reminds you when it bumps dcg.
- For another tool, edit `mise.toml`, run `mise lock --platform linux-x64,linux-arm64,macos-arm64` in the `templates/bootstrap/tools` folder, run `just cloud-tools-check`, and commit `mise.lock` and `.mise/locks/`.

Run `check.sh` before you push. Claude Code fetches `main` at session start. For Codex Cloud, [refresh and publish the environment](../../templates/bootstrap/README.md#codex-cloud-in-chatgpt) to use the new pins. `mise lock` writes a `uv.lock` for each `pypi:` tool, and needs the uv version that `mise.toml` pins on the machine that locks.

The `cloud-pins` script in `.chezmoiscripts` runs `bump.sh` at an apply on macOS when a cloud pin differs from the host. Without Docker it only prints the pins that differ.
