# dcg configuration

[`config.toml`](config.toml) sets the rule packs that [dcg](https://github.com/Dicklesworthstone/destructive_command_guard) uses to block a shell command. chezmoi installs it at `~/.config/dcg/config.toml` on the host and in the sandbox. The hook that runs dcg is in [`dot_claude/hooks/block-destructive-commands`](../../dot_claude/hooks/block-destructive-commands/README.md).

The pack links go to the upstream documentation at tag `v0.18.1`, the version of the mise pins that the [`block-destructive-commands` README](../../dot_claude/hooks/block-destructive-commands/docs/usage/install.md) lists. When you upgrade dcg, change the tag in the links.

## Default packs

dcg enables these packs when no configuration exists.

| Pack              | Blocks                                                                                         | Source                                                                                                                        |
| ----------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `core.filesystem` | `rm -rf` outside a temporary directory, `find -delete`, `shred`, `dd` over a file, a fork bomb | [core.md](https://github.com/Dicklesworthstone/destructive_command_guard/blob/v0.18.1/docs/packs/core.md#core-filesystem)     |
| `core.git`        | `reset --hard`, `clean -f`, `checkout -- <path>`, `push --force`, `branch -D`, `stash clear`   | [core.md](https://github.com/Dicklesworthstone/destructive_command_guard/blob/v0.18.1/docs/packs/core.md#core-git)            |
| `system.disk`     | `mkfs`, `wipefs`, `fdisk`, `dd` to a device, `lvremove`, `zfs destroy`                         | [system.md](https://github.com/Dicklesworthstone/destructive_command_guard/blob/v0.18.1/docs/packs/system.md#disk-operations) |

## Enabled packs

`config.toml` enables these packs. Each one is for a CLI that the host or the sandbox has.

| Pack                                         | Blocks                                                                                                                                                        | Why enabled                                                                              | Source                                                                                                                                                                                              |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `containers.docker`                          | `system prune`, `volume prune`, `volume rm`, `rm -f`, `rmi -f`, stop all containers                                                                           | The host and the sandbox each have a Docker engine. A prune can delete volumes.          | [containers.md](https://github.com/Dicklesworthstone/destructive_command_guard/blob/v0.18.1/docs/packs/containers.md#docker)                                                                        |
| `containers.compose`                         | `down -v`, `down --rmi all`, `rm -v`, `rm -f`                                                                                                                 | Same as `containers.docker`.                                                             | [containers.md](https://github.com/Dicklesworthstone/destructive_command_guard/blob/v0.18.1/docs/packs/containers.md#docker-compose)                                                                |
| `kubernetes.kubectl`                         | `delete namespace`, `delete --all`, `drain`, `cordon`, `scale --replicas=0`, `apply --prune`, PVC deletion                                                    | `kubectl` is installed.                                                                  | [kubernetes.md](https://github.com/Dicklesworthstone/destructive_command_guard/blob/v0.18.1/docs/packs/kubernetes.md#kubectl)                                                                       |
| `kubernetes.helm`                            | `uninstall`, `rollback`, `upgrade --force`, `upgrade --reset-values`                                                                                          | `helm` is installed. `list`, `status`, `template`, `diff`, and `--dry-run` still work.   | [kubernetes.md](https://github.com/Dicklesworthstone/destructive_command_guard/blob/v0.18.1/docs/packs/kubernetes.md#helm)                                                                          |
| `kubernetes.kustomize`                       | `kustomize build \| kubectl delete`, `kubectl delete -k`                                                                                                      | `kustomize` is installed.                                                                | [kubernetes.md](https://github.com/Dicklesworthstone/destructive_command_guard/blob/v0.18.1/docs/packs/kubernetes.md#kustomize)                                                                     |
| `infrastructure.terraform`                   | `destroy`, `plan -destroy`, `apply -auto-approve`, `taint`, `state rm`, `state mv`, `force-unlock`                                                            | `terraform` and `tofu` are installed. The pack covers both.                              | [infrastructure.md](https://github.com/Dicklesworthstone/destructive_command_guard/blob/v0.18.1/docs/packs/infrastructure.md#terraform)                                                             |
| `infrastructure.ansible`                     | An ad hoc `rm -rf` or reboot, a playbook on all hosts                                                                                                         | `ansible` is installed.                                                                  | [infrastructure.md](https://github.com/Dicklesworthstone/destructive_command_guard/blob/v0.18.1/docs/packs/infrastructure.md#ansible)                                                               |
| `platform.github`                            | `gh repo delete`, `gh repo archive`, a visibility change, release, secret, and gist deletion, `gh api -X DELETE`                                              | `gh` is installed. `list` and `view` still work.                                         | [platform.md](https://github.com/Dicklesworthstone/destructive_command_guard/blob/v0.18.1/docs/packs/platform.md#github-platform)                                                                   |
| `platform.gitlab`                            | `glab repo delete`, `glab repo archive`, release and variable deletion, deletion through `glab api`                                                           | `glab` is installed. `list` and `view` still work.                                       | [platform.md](https://github.com/Dicklesworthstone/destructive_command_guard/blob/v0.18.1/docs/packs/platform.md#gitlab-platform)                                                                   |
| `cloud.aws`                                  | `ec2 terminate-instances`, `s3 rm --recursive`, `s3 rb`, deletion of RDS, IAM, EKS, KMS, and CloudFormation resources                                         | `aws` is installed.                                                                      | [cloud.md](https://github.com/Dicklesworthstone/destructive_command_guard/blob/v0.18.1/docs/packs/cloud.md#aws-cli)                                                                                 |
| `cloud.azure`                                | `group delete`, `vm delete`, `aks delete`, `keyvault purge`, `role assignment delete`, `account subscription cancel`                                          | `az` is installed.                                                                       | [cloud.md](https://github.com/Dicklesworthstone/destructive_command_guard/blob/v0.18.1/docs/packs/cloud.md#azure-cli)                                                                               |
| `database.postgresql`                        | `DROP`, `TRUNCATE`, `DELETE` or `UPDATE` without `WHERE`, `dropdb`, `pg_dump --clean`                                                                         | `psql` is installed.                                                                     | [database.md](https://github.com/Dicklesworthstone/destructive_command_guard/blob/v0.18.1/docs/packs/database.md#postgresql)                                                                        |
| `database.sqlite`                            | `DROP TABLE`, `DELETE` or `UPDATE` without `WHERE`, `DROP COLUMN`, SQL from stdin                                                                             | `sqlite3` is installed.                                                                  | [database.md](https://github.com/Dicklesworthstone/destructive_command_guard/blob/v0.18.1/docs/packs/database.md#sqlite)                                                                            |
| `system.permissions`                         | `chmod 777`, recursive `chmod`, `chown`, or `chgrp` on a system directory                                                                                     | Very few false positives.                                                                | [system.md](https://github.com/Dicklesworthstone/destructive_command_guard/blob/v0.18.1/docs/packs/system.md#permissions)                                                                           |
| `system.services`                            | `systemctl stop`, `systemctl isolate`, `shutdown`, `reboot`, a runlevel change                                                                                | Very few false positives. `status`, `list`, and `journalctl` still work.                 | [system.md](https://github.com/Dicklesworthstone/destructive_command_guard/blob/v0.18.1/docs/packs/system.md#services)                                                                              |
| `package_managers`                           | `npm`, `yarn`, and `pnpm` publish, `npm unpublish`, a system `pip uninstall`, `pip install` from a URL                                                        | Blocks publish and system removals only. `pnpm install` still works.                     | [package_managers.md](https://github.com/Dicklesworthstone/destructive_command_guard/blob/v0.18.1/docs/packs/package_managers.md)                                                                   |
| `remote.rsync`                               | `rsync --delete` and its variants                                                                                                                             | `rsync` is the preferred sync tool. `--dry-run` still works.                             | [remote.md](https://github.com/Dicklesworthstone/destructive_command_guard/blob/v0.18.1/docs/packs/remote.md#rsync)                                                                                 |
| `secrets.vault`                              | `vault kv destroy`, `vault kv delete`, `vault kv metadata delete`, `secrets disable`, `auth disable`, token and lease revocation                              | For Vault use on the host. `vault status` and `list` still work.                         | [secrets.md](https://github.com/Dicklesworthstone/destructive_command_guard/blob/v0.18.1/docs/packs/secrets.md#hashicorp-vault)                                                                     |
| `secret_disclosure`                          | `vault read`, `vault kv get`, `op read`, `op item get`, `aws secretsmanager get-secret-value`, Infisical and Doppler reads                                    | Stops a secret value from going into the agent context or a file that the agent selects. | [secret_disclosure.md](https://github.com/Dicklesworthstone/destructive_command_guard/blob/v0.18.1/docs/packs/secret_disclosure.md)                                                                 |
| `careful_company_running_windows.guardrails` | `dcg allow-once`, `dcg allowlist add`, `dcg allowlist add-command`, `dcg uninstall`, a write to an agent's hook config. The other rules are for Windows only. | Stops an agent from approving its own exception. See [Exceptions](#exceptions).          | [careful_company_running_windows.md](https://github.com/Dicklesworthstone/destructive_command_guard/blob/v0.18.1/docs/packs/careful_company_running_windows.md#careful-company-guardrail-tampering) |

## Custom packs

`custom_paths` in [`config.toml`](config.toml) loads each YAML pack in `~/.config/dcg/packs/`. chezmoi installs the packs from [`packs/`](packs/).

| Pack                                        | Rule                                    | Blocks                                                                                                                                                                                                                  | Why                                                                                                                                                                                           |
| ------------------------------------------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`local.agent_hook`](packs/agent-hook.yaml) | `local.agent_hook:config-write`         | A `git config` command that writes, removes, or adds an `agent-hook.*` key, at any scope. A command with `get`, `list`, `--get`, `--list`, or `-l` passes.                                                              | The keys turn the advisory hooks off in one repository. Only you change them, with `/toggle-hook --repo`. See [`toggle-hook`](../../dot_claude/hooks/toggle-hook/README.md).                  |
| [`local.git_hooks`](packs/git-hooks.yaml)   | `local.git_hooks:commit-no-verify`      | A `git commit` with `--no-verify`, its abbreviations `--no-verif` and `--no-veri`, or `-n`, also in a cluster such as `-anm`.                                                                                           | The flag skips the git hooks [`block-secret-commits`](../git/hooks/block-secret-commits/README.md) and [`block-commit-attribution`](../git/hooks/block-commit-attribution/README.md).         |
| [`local.git_hooks`](packs/git-hooks.yaml)   | `local.git_hooks:merge-no-verify`       | A `git merge`, `git pull`, or `git push` with `--no-verify`.                                                                                                                                                            | The flag skips the `pre-merge-commit`, `commit-msg`, and `pre-push` hooks, so [`block-commit-attribution`](../git/hooks/block-commit-attribution/README.md) does not check the merge message. |
| [`local.git_hooks`](packs/git-hooks.yaml)   | `local.git_hooks:guard-config-write`    | A `git config` command that writes, removes, or adds a `hook.block-secret-commits.*` or `hook.block-commit-attribution.*` key, or removes its section. A command with `get`, `list`, `--get`, `--list`, or `-l` passes. | The keys turn off or replace a guard. Only you change them, in your own terminal. `hook.format-staged-files.*` stays free, because tests turn that hook off.                                  |
| [`local.git_hooks`](packs/git-hooks.yaml)   | `local.git_hooks:guard-config-override` | A `-c` or `--config-env` option of git, or a `GIT_CONFIG_KEY_<n>` variable on the same command, that sets a key of a guard.                                                                                             | The same as `guard-config-write`, for one command.                                                                                                                                            |

### Tests

Tests of `local.agent_hook` with dcg 0.15.3 on 2026-10-21, with `dcg test --config`:

- **Blocked:** `git config agent-hook.x.enabled false`, with `--local`, `--global`, `--add`, `--unset`, `--unset-all`, `--remove-section`, `set`, or `unset`. Also with `-C <dir>`, `-c <key>=<value>`, `--git-dir=<dir>`, a quoted key, a key in other case, `/usr/bin/git`, `sudo`, after `cd <dir> &&`, and in `bash -c`.
- **Allowed:** `git config --get`, `--get-all`, `--get-regexp`, `get`, `--list`, `list`, `-l`, and `git config user.name <name>`.

Tests of `local.git_hooks` with dcg 0.15.3 on 2026-10-29, with `dcg test --config`:

- **Blocked:** `git commit` with `--no-verify` before or after `-m x`, `-n -m x`, `-nm x`, `-anm x`, and `-qnm 'x'` after `git add . &&`. Also `--no-verif` after `git -C /tmp`, `/usr/bin/git`, after `cd <dir> &&`, and in `bash -c`.
- **Allowed:** `-n` and `--no-verify` inside a quoted message, `head -n` and `rg -n` after the commit, `git log -n 5`, `--amend --no-edit`, `-sm x`, `-m nope`, and a heredoc message on `-F -` that mentions `git commit --no-verify`.

Tests of the guard key rules of `local.git_hooks` with dcg 0.18.1 on 2026-12-16, with `dcg test --dialect posix --config`:

- **Blocked:** `git config hook.block-secret-commits.enabled false`, with `--local`, `--global --unset`, `--remove-section`, `set`, a quoted key, a section name in other case, `-C <dir>`, `/usr/bin/git`, after `cd <dir> &&`, and in `bash -c`. Also `git -c hook.<guard>.enabled=false commit`, after `-C <dir>` and after another `-c`, `--config-env=hook.<guard>.command=<var>`, and `GIT_CONFIG_KEY_0=hook.<guard>.enabled` before `git commit`.
- **Allowed:** `git config --get`, `get`, `--list`, and `-l`. Also each form above with `hook.format-staged-files`, a quoted commit message that names a guard key, `git log --grep`, and `rg` with a guard key.

Tests of `merge-no-verify` with dcg 0.18.1 on 2026-12-24, with `dcg test --dialect posix --config`:

- **Blocked:** `git merge` with `--no-verify` before or after the branch, after `git -C <dir>`, after `cd <dir> &&`, and in `bash -c`. Also `git pull --no-verify`, and on 2026-12-29 `git push --no-verify`.
- **Allowed:** `--no-verify-signatures`, `git merge -n`, which is `--no-stat`, `git push -n`, which is `--dry-run`, the flag inside a quoted message, and `rg -- --no-verify` after a merge.

### Known gaps

`local.git_hooks` does not catch other ways to skip a git hook: `GIT_CONFIG_GLOBAL` set to another file, `git commit-tree`, an edit of `.git/config`, the `noVerify` option of the omp `commit` helper in `eval`, and a `GIT_CONFIG_KEY_<n>` that an `export` in an earlier command sets. `env -u CLAUDECODE` hides the agent session, so `block-commit-attribution` does not check the commit. Agents use `--no-verify` out of habit when a hook blocks them, and the other ways are rare.

The `local.agent_hook` pack does not catch a write that does not name the key: an edit of `.git/config`, `git config --edit`, or a key in a shell variable. dcg also reads the body of a heredoc in a command as shell text. So an agent command whose heredoc holds a line such as `git config agent-hook.x.enabled false`, for example a script that writes documentation, is blocked. Write such text with the file tools of the agent.

## Exceptions

When dcg blocks a command that you want to run, you make the exception. The agent cannot: the `guardrails` pack blocks the commands below when an agent runs them.

In Claude Code and pi, type `!` and then the command in the prompt. Add `--yes` to `dcg allow-once` there, because dcg has no terminal for its confirmation and refuses the command without it. The `!` prefix runs the command in the session shell as your command, not as a tool call of the agent, so you do not need a second terminal. In Codex or omp, use a supported user-shell action, or run the command in a terminal in the same environment as the agent, the host or the sandbox. A conversational confirmation does not create a dcg exception.

| Scope                        | Command                                                                    | Effect                                                                                                                 |
| ---------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| One command, one run         | `dcg allow-once <code>`                                                    | Allows the exact blocked command, in the same directory. The first run uses it. An unused code expires after 24 hours. |
| One command, more runs       | `dcg allow-once <code> --reusable`                                         | The same, but the agent can run the command again until the code expires.                                              |
| One exact command, permanent | `dcg allowlist add-command "<command>" -r "<reason>"`                      | Allows that exact command text in all projects.                                                                        |
| One rule, in one project     | `dcg allowlist add <rule-id> -r "<reason>" --path <repo-root>`             | Allows all commands that the rule matches, in that directory and its subdirectories.                                   |
| One rule, for a limited time | `dcg allowlist add <rule-id> -r "<reason>" --expires 2026-11-01T00:00:00Z` | Allows the rule until that time. You can combine `--expires` with `--path`.                                            |
| One command, no checks       | `DCG_BYPASS=1 <command>`                                                   | Turns off all packs for that command. Use it only in your own terminal. In an agent command, it has no effect.         |

The approval command is in the block message, for example `dcg allow-once 059674`. The rule ID is in the `Rule:` line, for example `kubernetes.helm:rollback`. The pi and omp adapter uses dcg hook mode to obtain these details; `dcg test` does not return an approval code. The agent must show the actual code from the block, never invent one. If the block contains no code, obtain diagnostic output before choosing an exception.

dcg writes `allow-once` codes to `~/.config/dcg/pending_exceptions.jsonl` and allowlist entries to `~/.config/dcg/allowlist.toml`. chezmoi does not manage these files, so `just chezmoi` keeps them. The host and the sandbox each have their own files, so an exception on one does not apply on the other.

To see or remove exceptions:

```
dcg allow-once list
dcg allow-once revoke <code>
dcg allowlist list
dcg allowlist remove <rule-id>
dcg allowlist prune
```

`prune` removes expired allowlist entries. An agent can run `dcg allowlist list`, `remove`, and `prune`, because these commands do not give more permissions. `dcg allow-once list` is blocked for an agent.

## Packs not enabled

| Pack                                                                                                                 | Reason                                                                                                                                                                                          |
| -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`strict_git`](https://github.com/Dicklesworthstone/destructive_command_guard/blob/v0.18.1/docs/packs/strict_git.md) | It blocks `git rebase`, `git commit --amend`, `git cherry-pick`, `--force-with-lease`, and `git add .`. `/git:commit:extend`, `/git:rewrite:*`, and `/git:branches:cleanup` use these commands. |
| `windows.*`, other `careful_company_running_windows.*` packs                                                         | The host and the sandbox do not run Windows.                                                                                                                                                    |
| Vendor packs: payment, email, CDN, monitoring, messaging, search, feature flags, API gateway, backup, DNS, storage   | Their CLIs are not installed. Enable a pack when you install its CLI.                                                                                                                           |

The upstream [pack index](https://github.com/Dicklesworthstone/destructive_command_guard/blob/v0.18.1/docs/packs/README.md) lists all packs.

## Check

```
dcg packs --enabled
dcg explain "<command>"
```

The first command lists the enabled packs. The second shows the rule that blocks a command, or why dcg allows it.
