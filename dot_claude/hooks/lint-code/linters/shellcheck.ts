/**
 * shellcheck. It takes a chezmoi template too: shellcheck cannot parse {{ }}, so it reads the
 * text with each template action replaced, on the same lines.
 */
import { shebangOf, type Io, type Linter } from "../core.ts";

/**
 * The interpreter must be the shell, not an argument such as sh in "uv run --with sh". Before it can
 * come env with options and variables, or busybox. env -S can have the shell attached, as in -Szsh.
 * After the shell can come options, as in #!/bin/bash -e.
 */
const ENV = String.raw`env\s+(?:-\S+\s+|\w+=\S*\s+)*(?:-[iv0]*S|--split-string=)?(?:\S*\/)?`;
const shebang = (shells: string) =>
  new RegExp(String.raw`^#!\s*\S*\/(?:${ENV}|busybox\s+)?(${shells})(?:\s|$)`);
const SHEBANG = shebang("sh|bash|dash|ksh");

/**
 * The shells for which shellcheck gives only SC1071, which no edit of the script can fix, and
 * newer shells with their own syntax. The name can have a version, as in zsh-5.9.
 */
const UNSUPPORTED = shebang(String.raw`(?:zsh|fish|t?csh|nu|elvish|xonsh|pwsh)[-\d.]*`);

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
    const template = file.endsWith(".tmpl");
    if (template && !(await chezmoiSource(settings.root, io))) return undefined;
    const text = await io.read(file);
    if (UNSUPPORTED.test(shebangOf(text))) return undefined;
    // -x reads the files that the script sources, from its own folder too, so a variable that one of
    // them sets is not reported as unassigned (SC2154). It reports nothing in those files.
    if (!template) return { argv: ["shellcheck", "-S", "warning", "-x", "-P", "SCRIPTDIR", file] };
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
