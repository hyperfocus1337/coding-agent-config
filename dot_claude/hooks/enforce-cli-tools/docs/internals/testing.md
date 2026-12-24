# enforce-cli-tools testing

[`test/check.ts`](../../test/check.ts) is the self-check for the matcher in [`core.ts`](../../core.ts) and for its three adapters. It needs Node 23.6 or later on `PATH`, which runs `.ts` files without a flag.

## Run the check

Run it from the hook directory:

```sh
node test/check.ts
```

It prints one `FAIL` line for each failed case, then `all pass` or the failure count. It exits non-zero on a failure. `just hooks-check` runs it with the checks of the other hooks.

## Matcher cases

A banned tool in command position must block:

- The plain call.
- Wrappers and their arguments: `sudo npm ci`, `CI=1 npm run build`, `timeout -s KILL 30 npm ci`.
- A redirection or a shell keyword before the name: `>log npm i`, `if npm i; then`.
- A name with quotes or a backslash: `"npm" i`, `\npm i`.
- A full path: `/usr/local/bin/npm i`.
- Each way a second command can hide in one line: after `&&`, on the next line, in a subshell, in a `{ ...; }` group, in `$(...)`, `<(...)` or backticks, and in a string or heredoc that a shell runs, also through `cat <<EOF | bash`.
- A command after text that looks like the start of a quote or a heredoc: an apostrophe in a comment, a here-string, `$((1 << n))`.
- `((npm ci))` in a script for `dash` or `sh`, where it is two subshells.

A mention in an argument or in text must pass: `rg npm`, `git commit -m 'switch to npm'`, `npmrc-check`, and `command -v npm`. A separator in a quoted string, a comment or a heredoc body must pass too, and so must an array, a `case` pattern, a variable in arithmetic such as `$((npm != 0))`, and a word on a continued line. A heredoc that does not reach a shell must pass: `cat <<'EOF' >out | bash`, `bash 3<<'EOF' </dev/null`. In an unquoted heredoc, `$(...)` must block.

## Suggestion cases

- The suggestion swaps each place where a banned tool runs: after `;` and `&&`, in `$(...)` and backticks, and in the string of `bash -c`. One line can hold both banned tools.
- An argument, a path, a quoted text, a comment and an allowlisted tool stay unchanged.
- For each rule in `rules`, the hook allows its own suggestion.
- A multi-line command, a name that is split by quotes, a quoted name with a replacement of several words, and a line that takes too long to check get no suggestion.

## Guards

These cases cover faults that would break enforcement with no error:

- The shipped `rules` file parses to two rules. A lost last line fails this case.
- A multi-word replacement (`npx` to `pnpm dlx`) comes back whole.
- An allowlisted tool passes, and the other rules stay enforced.

## Adapters

Each adapter runs against a scratch repo whose `.agent-allow-cli-tools` file allows `yarn`:

- **`command.ts`:** runs as a child process. For `npm i`, it exits 2 with the message and the suggestion on stderr, and nothing on stdout. For `yarn add x`, it exits 0 with no output.
- **`pi.ts`:** runs with a stub `pi`. For `npm i`, it blocks, and the message names the allow file and gives the command that adds it to the exclude file of the repo. It passes `yarn add x`, and a call to a tool other than bash. With a context that pi does not trust, it blocks `yarn add x`, and the message says that the allow file has no effect.
- **`hooks/register.ts`:** runs with a stub `$` over the real files. It denies `npm i` and passes `yarn add x`. It is registered for Bash and Monitor, and passes a Monitor call with no command.
