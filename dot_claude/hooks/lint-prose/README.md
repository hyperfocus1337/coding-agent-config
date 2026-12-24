# lint-prose

Lints the prose in each Markdown, Org, HTML, or plain-text file that a Write, an Edit, or a shell command changed, through [Vale](https://vale.sh/), a prose linter. It gives the alerts to the model, so that the model fixes the text. It works in Claude Code, pi, omp, and Codex.

## What it checks

The hook checks the limits in `writing.md`:

- A paragraph, list item, or blockquote has at most 5 sentences and at most 150 words.
- A section without subheadings has at most 400 words.
- A paragraph does not walk through steps with "First, ... Then, ... Finally, ...". A list holds steps.

The [`styles` README](../../../dot_config/vale/styles/README.md) lists the rules and tells how to add a rule.

| Extension         | Vale reads                               |
| ----------------- | ---------------------------------------- |
| `.md` `.markdown` | Paragraphs, list items, blockquotes      |
| `.org`            | Paragraphs, list items, `#+begin_quote`  |
| `.html` `.htm`    | The text inside elements, not the markup |
| `.txt`            | Blocks of text between blank lines       |

The hook reports only the paragraphs that differ from `HEAD`, and skips temporary folders. [Files](docs/usage/files.md) gives the full rules.

## Requirements

The hook needs `vale` on `PATH`. It checks nothing when `vale` is not on `PATH`, or when `vale --version` fails. The second case covers a mise shim with no Vale version set for the current directory.

```sh
brew install vale # macOS
mise use -g vale # Linux, or any system with mise
```

The hook also needs the Vale config in `~/.config/vale/`, which `just chezmoi` deploys. For shell calls it needs [`track-session-changes`](../track-session-changes/README.md) in the same agent, because that hook writes the log of the changed files. The mod needs Claude Code 2.1.296 or later, the oldest version tested.

`command.ts` and `apply-patch.ts` need Node 23.6 or later, which runs `.ts` files without a flag. pi and omp load `pi.ts` and `omp.ts` in their own runtime. The Codex entry starts with `command -v node >/dev/null || exit 0`, so a machine without Node gets no error on each call. The `SessionStart` check then gives a warning, see [A missing `node` gives a warning](../README.md#shared-conventions).

Codex runs a hook only after you trust its entry. After the change from `hook.sh` to `command.ts`, and after the new Bash entry of 2026-11-03, trust the hooks again in the Codex TUI, on the host and in the devcontainer. See [`docs/agents/codex.md`](../../../docs/agents/codex.md#trust).

## What you see

The model gets each alert once per session, as one line: `path:line:column:rule:message`. You get a message when an alert comes back, or when Vale fails. See [Messages](docs/usage/messages.md).

The hook never changes the result of a call when the lint run itself breaks. See [Failure behavior](docs/usage/failures.md).

## Check files yourself

The hook and the `prose-cleanup` skill both run [`check.sh`](../../../dot_config/vale/scripts/check.sh). It gives Vale the shared config, so Vale never reads a repository's own Vale config. To check files yourself, run:

```sh
bash ~/.config/vale/scripts/check.sh README.md docs/*.md
```

To find and fix old alerts that the hook does not report, run `/prose-cleanup`.

## Turn it off

| Scope          | Command                          |
| -------------- | -------------------------------- |
| Session        | `/toggle-hook lint-prose`        |
| One repository | `/toggle-hook --repo lint-prose` |

Codex has no `/toggle-hook` command. [Settings](docs/usage/settings.md) gives the environment variables and the Git config key.

## Docs

[`docs/README.md`](docs/README.md) lists all pages: usage, and the technical pages for a person or an agent that changes the hook. Run the tests with `node test/check.ts`, see [testing](docs/internals/testing.md).
