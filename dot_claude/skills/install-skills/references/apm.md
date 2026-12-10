# Install a skill through APM

Step 3 of the `install-skills` skill for an `apm` row, at project or local scope. Use the section for the row's form.

## Whole package

Run in the project directory, with the harnesses of step 2:

```bash
apm install <git-ref> --target <harnesses>
```

This writes `<skills-dir>` for each target, creates `apm.yml` and `apm.lock.yaml`, and adds `apm_modules/` to `.gitignore`. Commit `apm.yml` and `apm.lock.yaml`, never `apm_modules/`. A later `apm install` in that project reuses the `targets:` list the first run wrote, so a second harness needs `--target` again.

## Skill subset

Repeat `--skill` for each skill of the package:

```bash
apm install neondatabase/agent-skills --skill neon --skill neon-postgres --target <harnesses>
```

apm writes the names into the `skills:` key of the package entry in `apm.yml` and into `apm.lock.yaml`, so a later bare `apm install` deploys the same subset. The flag is additive: a second run with `--skill neon-postgres` unions that name into the existing list instead of replacing it. `--skill '*'` resets the entry to the whole package. To drop one skill, edit the `skills:` list in `apm.yml` and re-run `apm install`.

`--target` does not update the `targets:` list in `apm.yml`; apm writes that list only when it creates the file. To add a harness for later bare installs, edit the list first:

```bash
yq -i '.targets = ((.targets // []) + ["codex"] | unique)' apm.yml
```

## One skill per subpath ref

For a row whose `id` carries `<name>`, run one install per entry of `skills`, with `<name>` replaced:

```bash
for name in figma-use figma-design-to-code figma-code-connect; do
  apm install "figma/mcp-server-guide/skills/$name" --target <harnesses> --no-policy
done
```

Each run adds its own `git:` entry to `apm.yml` and `apm.lock.yaml`. `--skill` does not apply: the ref already names one skill. `--no-policy` skips org policy enforcement for the run, which the user's install used. The upstream repo can ship more skills than the row lists; `why` names the optional ones. Add one with the same command.
