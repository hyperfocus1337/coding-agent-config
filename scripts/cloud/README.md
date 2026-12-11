# cloud

Scripts for the CLI tools that [`templates/web/bootstrap.sh`](../../templates/web/bootstrap.sh) installs in cloud sessions from [`mise.toml`](../../templates/web/mise.toml) and [`mise.lock`](../../templates/web/mise.lock). Both need Docker.

| Script                 | Recipe                   | Does                                                                                                                                                                                                                                                                                           |
| ---------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`check.sh`](check.sh) | `just cloud-tools-check` | Installs `mise.toml` in locked mode in amd64 and arm64 containers that block the hosts the cloud refuses. Its mise steps mirror `bootstrap.sh`, so change both together.                                                                                                                       |
| [`bump.sh`](bump.sh)   | `just cloud-tools-bump`  | Sets chezmoi and each pin that the host mise config also has, under any backend, to the host versions. Then it locks for both Linux platforms in the newest lockfile format (`mise lock --upgrade`) and runs `check.sh`. It stops when the pins already match. You commit and push the change. |

Every cloud session fetches these files from `main`, so push only after `check.sh` passes. The `cloud-pins` script in `.chezmoiscripts` runs `bump.sh` at an apply on macOS when a cloud pin differs from the host. Without Docker it only prints the pins that differ. See [`templates/web/README.md`](../../templates/web/README.md) for why the cloud install uses locked mode.
