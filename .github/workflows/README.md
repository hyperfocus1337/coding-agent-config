# Workflows

| Workflow                                   | Starts on                            | Does                                                                                                                                      |
| ------------------------------------------ | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| [`bootstrap.yml`](bootstrap.yml)           | Push to `main`, pull request, manual | Tests the cloud session setup and installs the pinned tools on amd64 and arm64. See [testing](../../templates/bootstrap/docs/testing.md). |
| [`publish-skills.yml`](publish-skills.yml) | Push to `main`, manual               | Publishes changed skills as GitHub Releases. See [publish-skills](../../scripts/publish/README.md).                                       |

## Why the bootstrap tests run here

- **No Docker on your machine:** `just cloud-tools-bump` only updates the pins. The container tests run on GitHub.
- **Native runners:** each architecture has its own runner, so no test needs emulation.
- **Pull request first:** new Claude Code cloud sessions read `main`, so a direct push makes the pins live before the tests end.

## Which files start the bootstrap workflow

The `paths` filter lists the files that the tests run, lint, or apply. The comments in `bootstrap.yml` explain each group. These choices are not obvious:

- **Markdown never starts a run.** The tests do not check its content. `publish-skills.yml` does not have this exclusion, because `SKILL.md` is part of what it publishes.
- **Templates and `modify_` scripts start a run, but most plain files in `dot_*` do not.** chezmoi executes the first group, so an error there can stop the setup of a cloud session. It only copies plain files.
- **The Herdr app config does not start a run.** `.chezmoiignore` leaves it out on Linux.
- **Order matters.** The last match wins, so keep the `!` patterns below the patterns that they limit.

When the bootstrap starts to use files in a new location, add that path to the filter. GitHub does not detect it.
