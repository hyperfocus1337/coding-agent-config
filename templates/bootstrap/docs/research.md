# Cloud bootstrap findings

Use the [implementation notes](implementation.md) to trace an install step to its script. Network policy and image versions can change. Repeat the check on the target platform before you rely on an earlier result.

## Codex Cloud

These observations come from the Linux x86-64 setup environment on 2026-12-15.

### Image and checkout

The environment supplied the checkout at `/workspace/coding-agent-config`, with Git, npm, uv, `python`, and jq on `PATH`. It also put `~/.local/bin` first on `PATH`. The [shared installer](../lib/bootstrap.sh) now installs yq through mise.

### npm provenance and Sigstore

Before yq moved into the manifest, with the package manager preset alone, mise installed 24 of 26 tools. The proxy returned HTTP 403 for a connection to `tuf-repo-cdn.sigstore.dev`. The aube backend needed `/17.root.json` from that host to verify the npm provenance of pnpm and oxfmt. The lock files pin package hashes, but the verifier also needs Sigstore trust data.

For this setup, the Sigstore verifier used the trust root bundled with npm in the pinned Node release. All five package tarballs matched the lock file hashes and their signed provenance. The two tools were installed from frozen locks and registered with `mise link`.

The [setup guide](../README.md#codex-cloud-in-chatgpt) includes the Sigstore host for fresh installs. A later [clean install](testing.md#codex-cloud) in Linux amd64 Docker installed all 27 tools, including yq, with unrestricted outbound access. The container used the Cloud image’s CA bundle to verify TLS connections through the proxy.

### Checks on the setup machine

Two runs of the launcher succeeded with all 26 tools present. The shared directory held 14 repository skills and 30 APM skills. A direct call to the installed `apply_patch` hook formatted a JavaScript file. A simulated `PreToolUse` input for `git reset --hard` got a denial from dcg. [Snapshot checks](testing.md#check-a-published-snapshot) cover activation in a new task.

## Claude Code

The observations below explain [`claude.sh`](../claude.sh). Each date is the date of the first commit that records the observation. The event occurred on or before that date.

### Network

The Claude Code proxy gave the following results.

| Host                                  | Result                                                       | The bootstrap uses it for            | Date       |
| ------------------------------------- | ------------------------------------------------------------ | ------------------------------------ | ---------- |
| The npm registry                      | Allowed                                                      | The mise binary, the `npm:` tools    | 2026-10-24 |
| PyPI                                  | Allowed                                                      | `apm-cli`, the `pypi:` tools         | 2026-07-15 |
| `conda.anaconda.org`                  | Allowed by default                                           | moreutils                            | 2026-12-11 |
| GitHub `releases/download/` URLs      | Allowed                                                      | The tool binaries in `mise.lock`     | 2026-10-24 |
| `raw.githubusercontent.com`           | Allowed. A copy can be up to 5 minutes old, and no redirects | The fetch of `claude.sh` by the hook | 2026-11-28 |
| `ppa.launchpadcontent.net`            | Allowed                                                      | git                                  | 2026-12-29 |
| `api.github.com` and release lookups  | 403, except for the repositories attached to the session     | Not used                             | 2026-10-24 |
| `mise-versions.jdx.dev`               | Not on the allowlist                                         | Not used                             | 2026-10-24 |
| `mise.jdx.dev`                        | Not allowed                                                  | Not used                             | 2026-10-24 |
| The release assets of `microsoft/apm` | Refused, see [GitHub access](#github-access)                 | Not used                             | 2026-07-15 |

### GitHub access

A cloud session scopes GitHub access to the repositories of the session. Three installers failed on that scope.

#### The apm installer

The documented way to install apm is `curl -sSL https://aka.ms/apm-unix | sh`, which downloads a release binary from the `microsoft/apm` GitHub repository. On 2026-07-15 that download failed with "GitHub access to this repository is not enabled for this session. Use `add_repo` to request access."

`add_repo` does not help. It is an interactive grant for one session, and the bootstrap runs unattended from the `SessionStart` hook before any interactive turn, so nothing is there to call it. It also grants only the API of a repository, while the binary is a release asset on a separate host that the grant may not cover.

apm also ships as the `apm-cli` wheel on PyPI, and the base image has `uv`. `uv tool install apm-cli` needs no GitHub access, no grant, and no interaction.

#### The chezmoi installer and the aqua backend of mise

The `get.chezmoi.io` installer looks up its tag at `github.com/twpayne/chezmoi/releases/<tag>` before it downloads. The GitHub proxy only serves API requests for repositories attached to the session, so that lookup got a 403.

The aqua backend of mise failed the same way on 2026-10-24. It reads release metadata from `mise-versions.jdx.dev`, which is not on the cloud allowlist, and then falls back to `api.github.com`. Only the `releases/download/` URLs go through.

### Base image and containers

- **Tools in the image:** git, npm, uv, the claude CLI, and `python`.
- **uv:** the uv of the image is older than 0.12.10 (2026-12-11).
- **Container reuse:** the platform keeps a built container and uses it again for later sessions. So a container can hold the tools of an earlier bootstrap (2026-12-12).
- **Restarts:** a cloud session can restart (2026-07-15).

### mise

#### The npm package and pnpm

The `mise` npm package gets its binary from the npm registry. Its `preinstall` script runs `npm install` itself to get the binary. pnpm 10 skips that script unless `--allow-build=mise` is set, so an install with pnpm gave no binary (2026-12-11). The `mise.run` installer needs `mise.jdx.dev`.

#### Lockfile format

mise 2026.10.18 reads lockfile format 3 at most. On 2026-12-12, a reused container had that version, and it stopped at the format 5 `mise.lock` with "unsupported lockfile version". Each tool then failed as "not in the lockfile", and the script stopped at `mise which chezmoi`. A `command -v mise` guard does not catch this, because a mise is present.

#### The `npm:` tools need aube

aube is the package manager built into mise. It reads the lock files in `.mise/locks/` that `mise lock` writes. With `MISE_NPM_PACKAGE_MANAGER=pnpm`, mise refuses an aube lock, and the `npm:` tools are then not installed (2026-11-28).

#### The `pypi:` tools need `python` and a new uv

mise installs a `pypi:` tool only when `python` is on `PATH` or mise manages a Python, and `python3` alone does not count. Without one, the install fails with "Python graph installs require an installed interpreter" (2026-12-11). The `node:22-bookworm` image of `just cloud-tools-check` has only `python3`.

mise needs uv 0.12.10 or later to write and to read the `uv.lock` files in `.mise/locks/`. The linters run in a venv of the Python that mise found, so their dependencies depend on its version.

#### moreutils

moreutils has no release binaries. The conda-forge package brings its own libraries and a perl for `ts`. Its `parallel` is not GNU parallel (2026-12-11).

### apm

#### `apm install -g` reads a global manifest, not the project one

`-g` installs to user scope from the global manifest at `~/.apm/apm.yml`, not from the `apm.yml` in the current directory. Some apm builds never read the project manifest under `-g` and stop with "No `~/.apm/apm.yml` found", also when they run from inside the repository. On 2026-07-15, `cd "$REPO_DIR" && apm install -g` gave an install that completed but was empty.

The [apm install reference](https://microsoft.github.io/apm/reference/cli/install/) documents `--refresh` as not valid with `--global`.

#### The global manifest is the whole install

`apm install -g` treats `~/.apm/apm.yml` as the whole user-scope install and removes what an earlier manifest put there. On 2026-12-11, an install of a second manifest that held only an `lsp:` block, after the install of the root [`apm.yml`](../../../apm.yml), removed all the skills of the root manifest and left only the LSP. That second manifest is gone, because a cloud session starts no language server, see [Session startup and language servers](#session-startup-and-language-servers).

The root manifest has no `lsp:` block, because locally it collides with the pyright-lsp plugin.

#### apm stops at an MCP server that exists

chezmoi registers context7 before the APM step, and apm stops at a server that exists already. On 2026-12-11, an `mcp:` entry for context7 made the whole install fail before it reached the LSP.

#### A failed install can look complete

A failed APM install can leave the files of an earlier install. The chezmoi script `90-apm` exits 0 after a failed install and does not run again until the manifest changes (2026-12-12).

### Session startup and language servers

#### What Claude Code reads at startup

- **2026-07-15** — Cloud sessions set `CLAUDE_CODE_REMOTE=true`. An APM failure in the `SessionStart` hook stopped installation before `chezmoi apply` without displaying the error.
- **2026-10-24** — Claude Code reads settings and scans for plugins before `SessionStart`. It reads `CLAUDE_ENV_FILE` before each Bash command.
- **2026-10-25** — Permission rules also take effect before the hook runs.
- **2026-12-11** — The environment setup script runs before Claude Code starts. It could not read the environment's configured variables.
- **2026-12-12** — A failed setup still started a session. Claude Code told the agent about the failure and saved the end of the output in `~/.claude/environment-manager/setup-script-failed`. A setup warning about a missing pyright language server went unnoticed because the script exited 0.

The [hooks reference](https://code.claude.com/docs/en/hooks) says Claude Code passes `SessionStart` stdout to the agent only on exit 0. This explains the [different exit codes for the hook and setup script](implementation.md#warnings-and-exit-status).

#### Why the bootstrap omits language servers

The 2026-12-11 tests showed that Claude Code looks for language server binaries using its own startup environment. Updating `PATH` for later Bash commands could not change which binaries it found at startup.

On 2026-12-12, a setup script installed the plugins before startup. Claude Code 2.1.346 loaded `apm-lsp` and `typescript6-lsp` but exposed no LSP tool. Its debug log recorded the reason.

> Hosted session with no workspace trust, or with tengu_moonlit_panda not served false: no plugin language server starts

The same message appeared when the plugins loaded again after `SessionStart`. The test did not invoke `/reload-plugins --force`. The [code intelligence documentation](https://code.claude.com/docs/en/plugins/code-intelligence) also documents this limitation.

The cloud bootstrap dropped the pyright `lsp:` entry that produced `~/.claude/skills/apm-lsp`. The [environment guide](environment.md#limitations-and-optional-components) lists the available command-line alternatives.
