/**
 * Dead document paths in plain text, such as `See docs/setup.md#install` in a comment. rumdl checks
 * only Markdown links in Markdown files, and lychee checks only links and URLs. A path counts as
 * dead only when git knows that the repository had the document: a rule for each missing path gave
 * about 50 findings in this repository, almost all paths of another repository or test input.
 * docs/linters/doc-refs.md has the limits.
 */
import type { Io, Settings } from "../core.ts";

/** The repo key agent-hook.lint-code.doc-refs. The check itself runs git. */
export const DOC_REFS = "doc-refs";

/**
 * A path that starts at a docs folder, with an optional heading. The lookbehind skips a URL, and the
 * lookahead a longer name, such as docs/setup.mdx or docs/setup.md.tmpl.
 */
const REF = /(?<![\w./-])(docs\/[\w./-]+\.md)(?![\w/-]|\.\w)(?:#([\p{L}\p{M}\p{N}_%-]+))?/gu;

/**
 * The dead paths in every file of the repository, also in a file that did not change; undefined if
 * none. The stop hook looks for the documents that differ from HEAD, and the full check for each
 * document that the history or the tree has.
 */
export async function docRefs(
  files: string[],
  io: Io,
  settings: Settings,
): Promise<string | undefined> {
  const off = (settings.disable ?? "").split(/[ ,]+/);
  const root = settings.root;
  if (!root || off.includes("all") || off.includes("refs") || settings.toolsOff?.has(DOC_REFS))
    return;
  const notice = (text: string | undefined) =>
    settings.notice?.(
      `Lint coverage incomplete: ${DOC_REFS}: ${text?.trim() || "a program could not start"}`,
    );
  const removed = ["--diff-filter=D", "--no-renames", "--name-only", "-z"];
  const deleted = new Set<string>();
  for (const argv of [
    ["git", "diff", ...removed, "HEAD"],
    ...(settings.all ? [["git", "log", ...removed, "--format=", "HEAD"]] : []),
  ]) {
    const ran = await io.run(argv);
    if (ran?.exitCode === 0) for (const name of ran.output.split("\0")) deleted.add(name.trim());
    // Before the first commit git fails here, and no document is deleted.
    else if ((await io.run(["git", "rev-parse", "--verify", "HEAD"]))?.exitCode === 0)
      notice(ran?.output);
  }
  const isDoc = (name: string) => /(^|\/)docs\/.*\.md$/.test(name);
  const present = new Set(files.map((file) => file.slice(root.length + 1)).filter(isDoc));
  if (!present.size && ![...deleted].some(isDoc)) return;

  // --untracked leaves out a tracked file that .gitignore matches, so one more run reads those. The
  // --no- options cancel the git settings grep.column, which changes the output, and
  // submodule.recurse, which --untracked refuses.
  const lines = new Set<string>();
  for (const untracked of [[], ["--untracked"]]) {
    const options = [
      "--no-color",
      "--no-column",
      "--no-recurse-submodules",
      "-z",
      "-n",
      "-I",
      "-E",
    ];
    const pattern = "docs/[A-Za-z0-9_./-]+\\.md";
    const found = await io.run(["git", "grep", ...untracked, ...options, pattern]);
    if (found?.exitCode === 0) for (const line of found.output.split("\n")) lines.add(line);
    else if (found?.exitCode !== 1) {
      notice(found?.output);
      return;
    }
  }

  const refs: { place: string; target?: string; anchor?: string }[] = [];
  for (const found of lines) {
    const [file = "", line, text = ""] = found.split("\0");
    for (const [ref, name, anchor] of text.matchAll(REF)) {
      // A path starts at the root or at a folder above the file, such as the folder of a hook.
      const folders = file.split("/").slice(0, -1);
      const candidates = [...folders.keys(), folders.length]
        .map((depth) => [...folders.slice(0, depth), name].join("/"))
        .reverse();
      let target: string | undefined;
      for (const candidate of candidates)
        if (!target && (await io.stat(`${root}/${candidate}`))?.isFile) target = candidate;
      const place = `${file}:${line}: ${ref}`;
      if (target ? anchor && present.has(target) : candidates.some((name) => deleted.has(name)))
        refs.push({ place, target, anchor });
    }
  }

  // rumdl knows the headings of a document: it gets the text with one link to each anchor below it.
  const missing = new Set<string>();
  for (const target of new Set(refs.flatMap((ref) => ref.target ?? []))) {
    const anchors = refs.flatMap((ref) => (ref.target === target ? (ref.anchor ?? []) : []));
    let text: string;
    try {
      text = `${await io.read(`${root}/${target}`)}\n\n`;
    } catch (error) {
      notice(`${target}: ${String(error)}`);
      continue;
    }
    const ran = await io.run(
      ["rumdl", "check", "--no-config", "--no-cache", "--enable", "MD051", "--color", "never", "-"],
      { stdin: text + anchors.map((anchor) => `[x](#${anchor})\n`).join("") },
    );
    if (ran?.exitCode === 0) continue;
    const found = [...(ran?.output.matchAll(/:(\d+):\d+: \[MD051\]/g) ?? [])];
    if (!found.length) notice(ran && `rumdl: ${ran.output}`);
    const above = text.split("\n").length;
    for (const [, line] of found) missing.add(`${target}#${anchors[Number(line) - above]}`);
  }

  const dead = refs.flatMap(({ place, target, anchor }) => {
    if (!target) return `${place}: the document was deleted or moved\n`;
    return missing.has(`${target}#${anchor}`) ? `${place}: the document has no such heading\n` : [];
  });
  return dead.join("") || undefined;
}
