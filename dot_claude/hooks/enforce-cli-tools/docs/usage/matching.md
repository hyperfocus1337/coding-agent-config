# What enforce-cli-tools blocks

The hook checks only the **command position**: the first word of each command that the line runs. A banned name in an argument or in text does not count. For each shell call, the hook does these steps:

1. It splits the line into commands at `&`, `|`, `;`, and newlines. The commands in a subshell `( )`, a group `{ ...; }`, a substitution `$( )` or `<( )`, and backticks count wherever they sit in the line, also in a double-quoted string. Other quoted text, a comment, the words of an array, and the pattern of a `case` arm are not commands. A backslash at the end of a line continues the command.
2. In each command, it steps over redirections such as `>log`, shell keywords such as `if`, `then`, `do`, `!` and `time`, `VAR=value` assignments, and these wrappers: `sudo`, `env`, `command`, `builtin`, `exec`, `nohup`, `timeout`, `nice`, `stdbuf`, `xargs`, `caffeinate`, `corepack`, `time`. After a wrapper, it also steps over the flags, the value of a flag such as `root` in `sudo -u root`, and a number such as `30` in `timeout 30`. `command -v npm` is a lookup and passes.
3. It removes quotes, backslashes, and a leading path from the next word, and compares the word with the rules.
4. When the command is `eval` or `sh`, `bash`, `zsh`, `dash` or `fish`, it reads the string after `-c`, or the heredoc that is its stdin, as a command line of its own. This includes a heredoc from `cat <<EOF | bash` or from a copied descriptor, as in `bash 3<<EOF <&3`. It excludes a heredoc that a later redirection such as `</dev/null` replaces, and one that `cat <<EOF >out | bash` writes to a file.
5. It reports only the **first** violation. One clear message is better than a list, and the fix runs the hook again.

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
if npm ci; then ls; fi # shell keyword skipped
sudo -u root npm i     # flag value skipped
bash -c 'npm i'        # string that a shell runs
```

These commands pass, because the banned name is never in command position:

```sh
rg npm
git commit -m "switch to npm"
git commit -m "fix; npm bump"   # separator inside a quoted string
echo "a && npm i"
cat package-lock.json
npmrc-check
command -v npm                  # lookup
tools=(npm yarn)                # array
```

## Heredocs

The body of a heredoc is text, except for a shell that reads it as its script. With an unquoted delimiter (`<<EOF`), the shell runs each `$( )` and backtick span in the body, so the hook checks those spans. With a quoted delimiter (`<<'EOF'`, `<<"EOF"`, `<<\EOF`), nothing in the body runs.

## Gaps

The hook reads the text of the command and expands nothing. These calls pass:

- A name in a variable, or behind an alias or a script: `x=npm; $x i`, `./install.sh`.
- A program that runs another command and is not in the list of wrappers: `find . -exec npm i \;`, `mise exec -- npm i`, `ssh host 'npm i'`. The same applies to a command string for `env -S`.
- A script that reaches a shell in another way than `-c`, a heredoc or `cat <<EOF |`: `bash <<< 'npm i'`, `cat - <<EOF | bash`, `cat <<EOF | tee f | bash`, `bash /dev/stdin <<EOF`.
- A shell command that the agent runs through a tool that the hook is not registered for, such as PowerShell in Claude Code. Two routes are not tested: the `sh` helper of an eval cell in omp, and text that the model types into a shell that already runs in Codex.
