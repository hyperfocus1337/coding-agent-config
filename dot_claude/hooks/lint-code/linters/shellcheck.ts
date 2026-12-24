/**
 * shellcheck. It takes a chezmoi template too: shellcheck cannot parse {{ }}, so it reads the
 * text with each template action replaced, on the same lines.
 */
import { shebangOf, type Io, type Linter } from "../core.ts";

/**
 * The interpreter must be the shell, not an argument such as sh in "uv run --with sh". Before it can
 * come env with options and variables, or busybox. After it can come options, as in #!/bin/bash -e.
 */
const SHEBANG =
  /^#!\s*\S*\/(?:env\s+(?:-\S+\s+|\w+=\S*\s+)*(?:\S*\/)?|busybox\s+)?(sh|bash|dash|ksh)(?:\s|$)/;

/** A chezmoi source: in another repository a .tmpl file can have a different template syntax. */
async function chezmoiSource(root: string | undefined, io: Io): Promise<boolean> {
  for (const name of [".chezmoiscripts", ".chezmoiignore", ".chezmoiroot"])
    if (root && (await io.stat(`${root}/${name}`))) return true;
  return false;
}

/**
 * The template with a placeholder word for each action, and ":" for a line that is only an
 * action. Line numbers stay the same.
 * shortcut: the placeholder is one word, so shellcheck does not report a missing quote around
 * an action whose value has spaces. Render the template first if that check is necessary.
 */
export const withoutActions = (text: string) =>
  text
    .replace(/\{\{[\s\S]*?\}\}/g, (action) => `__TMPL__${action.replace(/[^\n]/g, "")}`)
    .replace(/^[ \t]*__TMPL__[ \t]*$/gm, ":");

export const shellcheck: Linter = {
  key: "sh",
  extensions: ["sh", "bash"],
  tools: ["shellcheck"],
  shebang: SHEBANG,
  async command(file, io, settings) {
    if (!file.endsWith(".tmpl")) return { argv: ["shellcheck", "-S", "warning", file] };
    if (!(await chezmoiSource(settings.root, io))) return undefined;
    const text = await io.read(file);
    // The shebang can be below an action, where shellcheck does not look for it.
    const dialect =
      SHEBANG.exec(shebangOf(text))?.[1] ?? (file.endsWith(".bash.tmpl") ? "bash" : "sh");
    return {
      argv: ["shellcheck", "-S", "warning", "-s", dialect, "-"],
      stdin: withoutActions(text),
      rewrite: (output) => output.replace(/^In - line /gm, () => `In ${file} line `),
    };
  },
};
