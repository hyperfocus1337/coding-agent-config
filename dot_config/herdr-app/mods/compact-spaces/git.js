// Uncommitted changes to the tracked files of a repo: the changed files and the added and deleted
// lines, shown after the branch in a space's row.
import { div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { exec } from "herdr";

// Reads that never write the index (git diff refreshes it even with --no-optional-locks).
const READ = [
  "--no-optional-locks",
  "-c",
  "core.fsmonitor=false",
  "-c",
  "diff.autoRefreshIndex=false",
];

// Changed tracked files in `git status --porcelain=v1 -z --no-renames` output: one entry each.
export const changedFiles = (out) => out.split("\0").filter(Boolean).length;

// Lines in `git diff --shortstat` output: " 2 files changed, 5 insertions(+), 1 deletion(-)".
export const shortstat = (out) => ({
  added: Number(/(\d+) insertion/.exec(out)?.[1] ?? 0),
  deleted: Number(/(\d+) deletion/.exec(out)?.[1] ?? 0),
});

// { files, added, deleted } of the worktree at top. status counts files (it skips stat-only
// changes); diff counts lines only when a file changed.
export async function uncommitted(top, on) {
  const status = await exec(
    "git",
    [...READ, "status", "--porcelain=v1", "-z", "--no-renames", "--untracked-files=no"],
    { cwd: top, on },
  );
  const files = status.code === 0 ? changedFiles(status.stdout) : 0;
  const stat = files
    ? await exec("git", [...READ, "diff", "HEAD", "--shortstat"], { cwd: top, on })
    : null;
  return { files, ...shortstat(stat?.code === 0 ? stat.stdout : "") };
}

// A text of the row's git tail with the px it takes: about 7 px a character at the 11.5 px size
// of the tail.
export const part = (text, color) => ({
  w: 7 * text.length,
  el: div().flex_none().text_color(color).child(text),
});

// True when the Git counts choice of the layout shows the part: "files", "added" or "deleted". The
// choice is all, lines (added and deleted), none, or the one part to show. A layout without the
// option shows all.
export const shown = (choice, name) =>
  ({ all: true, lines: name !== "files" })[choice ?? "all"] ?? choice === name;

// The parts of the row's git tail: the files icon and count, +added, −deleted. choice: the Git
// counts choice of the layout.
export function changes(g, t, choice) {
  const files = String(g.files);
  return [
    g.files > 0 &&
      shown(choice, "files") && {
        // The icon and its gap take 13 px.
        w: 13 + 7 * files.length,
        el: h_flex()
          .flex_none()
          .gap(2)
          .items_center()
          .child(svg("mods/workspace-chrome/files.svg").size(11).flex_none())
          .child(files),
      },
    g.added > 0 && shown(choice, "added") && part(`+${g.added}`, t.ansi2),
    g.deleted > 0 && shown(choice, "deleted") && part(`−${g.deleted}`, t.ansi1),
  ].filter(Boolean);
}

// The elements of the parts that fit in room px with 5 px between them. A part with no room goes
// with every part after it, so a row never shows a later count without an earlier one.
export function fitting(parts, room) {
  const n = parts.findIndex((p, i) => (room -= p.w + (i ? 5 : 0)) < 0);
  return (n < 0 ? parts : parts.slice(0, n)).map((p) => p.el);
}

// Self-check of the two parsers, run by herdr-app check.
export function selfCheck() {
  const ok = (cond, what) => {
    if (!cond) throw new Error("compact-spaces git self-check: " + what);
  };
  ok(changedFiles("") === 0, "no output is no files");
  ok(changedFiles(" M a b.txt\0M  c\0") === 2, "counts entries, also with a space in a name");
  const both = shortstat(" 2 files changed, 5 insertions(+), 1 deletion(-)\n");
  ok(both.added === 5 && both.deleted === 1, "reads both counts");
  const del = shortstat(" 1 file changed, 3 deletions(-)\n");
  ok(del.added === 0 && del.deleted === 3, "reads a missing count as 0");
  const picks = (choice) => ["files", "added", "deleted"].filter((n) => shown(choice, n)).join();
  ok(picks(undefined) === "files,added,deleted", "shows all without the option");
  ok(picks("lines") === "added,deleted", "lines shows added and deleted");
  ok(picks("deleted") === "deleted" && picks("none") === "", "shows one part, or none");
  const parts = [20, 21, 21].map((w, el) => ({ w, el }));
  ok(fitting(parts, 72).length === 3, "shows every part that fits");
  ok(fitting(parts, 71).join() === "0,1", "drops the last part with no room");
  ok(fitting(parts, 19).length === 0, "shows no part in a row with no room");
  ok(
    fitting(
      [
        { w: 30, el: 0 },
        { w: 5, el: 1 },
      ],
      10,
    ).length === 0,
    "drops the parts after a dropped one",
  );
}
