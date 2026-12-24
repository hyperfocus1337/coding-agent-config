# What enforce-cli-tools blocks

The hook checks only the **command position**: the first word of each command that the line runs. A banned name in an argument or in text does not count. For each Bash call, the hook does these steps:

1. It splits the line into commands at `&`, `|`, `;`, and newlines. It also splits at the brackets of a subshell `( )`, a group `{ ...; }`, a substitution `$( )`, and backticks, so the command inside them counts wherever it sits in the line. A separator inside a quoted string does not split.
2. In each command, it steps over `VAR=value` assignments and these wrappers: `sudo`, `env`, `command`, `builtin`, `exec`, `nohup`, `time`, `timeout`, `nice`, `stdbuf`, `xargs`. After a wrapper, it also steps over each word that starts with `-` or a digit, such as `30` in `timeout 30`.
3. It removes a leading path from the next word and compares the word with the rules.
4. It reports only the **first** violation. One clear message is better than a list, and the fix runs the hook again.

These commands block:

```sh
npm i                  # plain invocation
sudo npm ci            # wrapper skipped
CI=1 npm run build     # env assignment skipped
timeout 30 npm ci      # wrapper argument skipped too
/usr/local/bin/npm i   # path stripped
cd web && yarn add x   # second segment
cd web
npm i                  # second line
(cd web && npm i)      # subshell
{ npm i; }             # group
echo $(npm bin)        # substitution, even as an argument
```

These commands pass, because the banned name is never in command position:

```sh
rg npm
git commit -m "switch to npm"
git commit -m "fix; npm bump"   # separator inside a quoted string
echo "a && npm i"
cat package-lock.json
npmrc-check
```

## Gaps

A heredoc with a quoted delimiter (`<<'EOF'`, `<<"EOF"`, `<<\EOF`) runs nothing, so the hook ignores its body. Three gaps remain:

- An unquoted heredoc body can run `$(...)`, so the hook still splits it. A separator in its text can start a false command and block the call. The [overrides](settings.md#allow-a-tool-in-one-repo) clear that case.
- A banned tool inside a quoted span is invisible, so `sh -c 'npm i'` passes.
- A wrapper flag value that is a word counts as the command. `sudo -u root npm i` and `timeout -s KILL 30 npm ci` pass, because the hook reads `root` and `KILL` as the command.

A real shell-word parser is the upgrade path. The heredoc gap and the quoted-span gap are not worth one yet.
