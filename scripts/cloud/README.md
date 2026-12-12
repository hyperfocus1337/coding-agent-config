# cloud

Scripts for the CLI tools that [`templates/web/bootstrap.sh`](../../templates/web/bootstrap.sh) installs in cloud sessions from [`mise.toml`](../../templates/web/tools/mise.toml) and [`mise.lock`](../../templates/web/tools/mise.lock). Both need Docker.

| Script                 | Recipe                   | Does                                                                                                                                                                                                                                                                                                           |
| ---------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`check.sh`](check.sh) | `just cloud-tools-check` | Installs `mise.toml` in locked mode in amd64 and arm64 containers that block the hosts the cloud refuses. Its mise steps mirror `bootstrap.sh`, so change both together.                                                                                                                                       |
| [`bump.sh`](bump.sh)   | `just cloud-tools-bump`  | Sets chezmoi and each pin that the host mise config also has, under any backend, to the host versions. Then it locks for both Linux platforms and macos-arm64 in the newest lockfile format (`mise lock --upgrade`) and runs `check.sh`. It stops when the pins already match. You commit and push the change. |

See [`templates/web/docs/implementation.md`](../../templates/web/docs/implementation.md#cli-tools-install-with-mise-in-locked-mode) for why the cloud install uses locked mode.

## Change the pins

- chezmoi and every tool that the host mise config also pins (dcg, rumdl, tflint, oxfmt, and typescript) follow the host versions. Run `just cloud-tools-bump`, which copies the host pins to `mise.toml`, locks, and runs `just cloud-tools-check`. Then commit `mise.toml`, `mise.lock`, and `.mise/locks/`, and push. The monthly `mise-bump` script in the chezmoi dotfiles repository reminds you when it bumps dcg.
- For another tool, edit `mise.toml`, run `mise lock --platform linux-x64,linux-arm64,macos-arm64` in the `templates/web/tools` folder, run `just cloud-tools-check`, and commit `mise.lock` and `.mise/locks/`.

Every cloud session fetches these files from `main`, so push only after `check.sh` passes. `mise lock` writes a `uv.lock` for each `pypi:` tool, and needs the uv version that `mise.toml` pins on the machine that locks.

The `cloud-pins` script in `.chezmoiscripts` runs `bump.sh` at an apply on macOS when a cloud pin differs from the host. Without Docker it only prints the pins that differ.
