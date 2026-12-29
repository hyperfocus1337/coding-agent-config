# varlock configuration

[varlock](https://varlock.dev) gives the values of an env file to one command and redacts them from its output, so an agent can use a secret that it does not see. [`config.json`](config.json) turns its telemetry off, which is on by default.

```sh
varlock run --redact-stdout -p .env -- <command>
```

The [`secrets.md`](../../dot_claude/rules/secrets.md) rule tells agents to use it. The `local.env_files` pack of [dcg](../dcg/README.md#custom-packs) blocks the commands that print an env file, the varlock commands that print real values, and `varlock run` without `--redact-stdout`.

## Pins

| Environment | Pin                                                                                |
| ----------- | ---------------------------------------------------------------------------------- |
| Host        | `dot_config/mise/config.toml` in the chezmoi dotfiles repository                   |
| Sandbox     | `mise.toml` in the coding-agent-sandbox repository                                 |
| Cloud       | [`templates/bootstrap/tools/mise.toml`](../../templates/bootstrap/tools/mise.toml) |

## Limits

Tests with varlock 1.26.0 and placeholder values on 2026-12-29:

- **Values that a schema does not mark as sensitive:** without `-p .env`, varlock reads `.env.schema`. If the schema has `@defaultSensitive=false`, `varlock run` and `varlock load --agent` show each value that has no `@sensitive` mark. With `-p .env`, varlock redacted all values.
- **Terminal output:** varlock does not redact it. With `--redact-stdout`, it stops with an error before it runs the command.
- **Changed values:** a value in base64, URL encoding, or JSON escapes is not redacted.
- **Numbers:** a value that is only digits, or `true` or `false`, is not redacted.
- **Split output:** when a program prints a value in two parts with a pause, the first part is visible.
- **Broken env file:** when a quote is not closed at the end of the file, the parse error of varlock shows that line, with the value.
- **Lists:** `varlock load --agent --format json-full` shows the values of a list, so dcg blocks that format.
- **First characters:** the first two characters of each value stay visible.
