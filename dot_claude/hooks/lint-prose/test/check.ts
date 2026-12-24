/**
 * Self-check for ../core.ts and its adapters: the test.sh cases through
 * command.ts with the real Vale, and the pi and mod adapters with stubs over
 * the real files.
 *
 * Run: node test/check.ts, from the hook directory. Needs vale and git.
 * Fixtures live under $HOME, because the hook skips /tmp and $TMPDIR.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { check as lintProse, shellFiles } from "../core.ts";
import { nodeIo } from "../io.ts";
import { register } from "../hooks/register.ts";
import ompExtension from "../omp.ts";
import extension from "../pi.ts";

const hook = path.dirname(path.dirname(new URL(import.meta.url).pathname));
// A hook that /toggle-hook turned off in the agent that runs this check
// still runs here.
delete process.env.AGENT_HOOKS_DISABLE;
// The Vale config in the chezmoi source, not the applied copy in ~/.config.
const valeDir = path.resolve(hook, "../../../dot_config/vale");

let failures = 0;
async function check(what: string, run: () => void | Promise<void>) {
  try {
    await run();
  } catch (error) {
    failures += 1;
    console.error(`FAIL ${what}\n  ${(error as Error).message}`);
  }
}

// Without vale the hook turns itself off and every case would pass.
if (spawnSync("vale", ["--version"]).status !== 0) {
  console.log("SKIP no vale on PATH");
  process.exit(0);
}

const tmp = fs.mkdtempSync(path.join(os.homedir(), ".lint-prose-test."));
const write = (file: string, text: string) => {
  fs.writeFileSync(file, text);
  return file;
};
const base: Record<string, string | undefined> = {
  ...process.env,
  LINT_PROSE_VALE_DIR: valeDir,
  CLAUDE_LINT_DISABLE: undefined,
};

/** Runs command.ts on a payload; returns the exit code and stderr. */
function run(payload: object, env: Record<string, string | undefined> = {}, args: string[] = []) {
  const ran = spawnSync(process.execPath, [`${hook}/command.ts`, ...args], {
    input: JSON.stringify(payload),
    encoding: "utf8",
    env: { ...base, ...env },
  });
  return { status: ran.status, out: ran.stdout + ran.stderr };
}
const edit = (file: string, extra: object = {}) => ({
  hook_event_name: "PostToolUse",
  tool_input: { file_path: file },
  ...extra,
});
async function expect(what: string, ran: ReturnType<typeof run>, status: number, holds = "") {
  await check(what, () => {
    assert.equal(ran.status, status, ran.out);
    assert.ok(ran.out.includes(holds), `output does not hold '${holds}'`);
    if (!holds) assert.equal(ran.out, "");
  });
}

const long = "One. Two. Three. Four. Five. Six, the last sentence here.";

// --- AGENT_HOOKS_DISABLE ---

await check("AGENT_HOOKS_DISABLE that names the hook: nothing runs", async () =>
  assert.deepEqual(
    await lintProse(
      "/x/a.md",
      "s",
      new Proxy({}, { get: () => () => assert.fail("the hook ran") }) as never,
      {
        valeDir: "/x",
        hooksOff: "lint-code lint-prose",
      },
    ),
    {},
  ),
);

// --- git config agent-hook.lint-prose.enabled, with stub I/O ---

for (const [config, programs] of [
  ["false\n", ["git"]],
  ["", ["git", "vale"]],
] as const)
  await check(`git config prints ${JSON.stringify(config)}`, async () => {
    const ran: string[][] = [];
    const io = {
      isFile: async () => true,
      realpath: async (path: string) => path,
      run: async (argv: string[]) => {
        ran.push(argv);
        // vale --version fails, so the hook stops there.
        return { exitCode: 1, stdout: config, stderr: "" };
      },
    };
    await lintProse("/x/a.md", "s", io as never, { valeDir: "/x" });
    assert.deepEqual(
      ran.map(([program]) => program),
      programs,
    );
  });

// --- io.ts ---

await check("io.ts: a character that is split over two chunks stays whole", async () => {
  const script =
    "process.stdout.write(Buffer.from([0xc3]));" +
    "setTimeout(() => process.stdout.write(Buffer.from([0xa9])), 50);";
  const ran = await nodeIo().run([process.execPath, "-e", script], tmp);
  assert.equal(ran?.stdout, "é");
});
await check(
  "io.ts: a program that hangs counts as missing, also when its child hangs",
  async () => {
    const start = Date.now();
    const ran = await nodeIo(100).run(["bash", "-c", "sleep 3 | cat; true"], tmp);
    assert.equal(ran, undefined);
    assert.ok(Date.now() - start < 2000, "the run waited for the child");
  },
);
await check("io.ts: a timeout also stops the children of the program", async () => {
  // The form of check.sh: a pipeline under bash. The limit leaves bash the time to start it.
  const late = `${tmp}/late`;
  const pipeline = `(sleep 2; echo late >'${late}') | cat; true`;
  assert.equal(await nodeIo(1000).run(["bash", "-c", pipeline], tmp), undefined);
  await new Promise((resolve) => setTimeout(resolve, 2000));
  assert.ok(!fs.existsSync(late), "a child ran on after the timeout");
});

// --- Markdown ---
const longMd = write(`${tmp}/long.md`, `# Title\n\n${long}\n\nOne. Two. Three. Four. Five.\n`);
let ran = run(edit(longMd));
await expect("Write blocks a paragraph over 5 sentences", ran, 2, "long.md:3:");
await check("5 sentences are allowed", () => assert.ok(!ran.out.includes("long.md:5:")));

ran = run(edit(write(`${tmp}/item.md`, `- ${long}\n- Short item.\n`)));
await expect("a list item over 5 sentences is blocked", ran, 2, "item.md:1:");

// One sentence of n words.
const words = (n: number) => `${Array(n).fill("word").join(" ")}.`;
ran = run(edit(write(`${tmp}/words.md`, `${words(151)}\n\n- ${words(151)}\n\n${words(150)}\n`)));
await expect("a paragraph over 150 words is blocked", ran, 2, "words.md:1:");
await check("a list item over 150 words is blocked, 150 words pass", () => {
  assert.ok(ran.out.includes("words.md:3:"), ran.out);
  assert.ok(!ran.out.includes("words.md:5:"), ran.out);
});

// n paragraphs of 90 words. Vale counts the heading words too.
const paragraphs = (n: number) => Array(n).fill(words(90)).join("\n\n");
const section = paragraphs(5);
ran = run(edit(write(`${tmp}/section.md`, `# Title\n\n${section}\n`)));
await expect("a section over 400 words is blocked", ran, 2, "section.md:1:");
ran = run(
  edit(write(`${tmp}/section.md`, `# Title\n\n## A\n\n${section}\n\n## B\n\n${section}\n`)),
);
await expect("a section over 400 words is blocked under its own heading", ran, 2, "section.md:3:");
await check("a section with subheadings counts each one", () =>
  assert.equal(ran.out.match(/SectionWords/g)?.length, 2, ran.out),
);
ran = run(
  edit(
    write(`${tmp}/section.md`, `# Title\n\n## A\n\n${paragraphs(1)}\n\n## B\n\n${paragraphs(4)}\n`),
  ),
);
await expect("sections of 400 words or less pass", ran, 0);

ran = run(edit(write(`${tmp}/steps.md`, "First, install it. Then, run it. Finally, check it.\n")));
await expect("steps in prose are blocked", ran, 2, "steps.md:1:");
ran = run(
  edit(
    write(`${tmp}/steps.md`, "Then, run it. Also, check it.\n\n- First, a. Then, b. Finally, c.\n"),
  ),
);
await expect("2 sequence words, or steps in a list item, pass", ran, 0);

ran = run(
  edit(
    write(
      `${tmp}/skip.md`,
      `---\nargument-hint: [a | b]\ndescription: ${long}\n---\n\n\`\`\`\n${long}\n\`\`\`\n\nUse \`a.b. c.d. e.f. g.h.\` here, e.g. this. Or i.e. that. Three. Four. Five.\n`,
    ),
  ),
);
await expect("invalid frontmatter, code, and abbreviations are not counted", ran, 0);

// --- Org ---
ran = run(
  edit(
    write(
      `${tmp}/long.org`,
      `#+title: A [b] {c}\n\n* A. B. C. D. E. F. G.\n\n${long}\n\n#+begin_src sh\n${long}\n#+end_src\n`,
    ),
  ),
);
await expect("Org: a long paragraph is blocked", ran, 2, "long.org:5:");
await check("Org: keywords, headings, and src blocks are not counted", () =>
  assert.equal(ran.out.match(/ParagraphLength/g)?.length, 1),
);

// --- HTML ---
ran = run(
  edit(
    write(
      `${tmp}/ok.html`,
      `<html><head><script>a. b. c. d. e. f. g.</script></head>\n<body><pre>${long}</pre>\n<p>Short.</p></body></html>\n`,
    ),
  ),
);
await expect("HTML: script and pre are not counted", ran, 0);

// --- Plain text ---
ran = run(edit(write(`${tmp}/notes.txt`, `${long}\n\nShort.\n`)));
await expect("plain text: a long paragraph is blocked", ran, 2, "notes.txt:1:");

// --- Shell calls, through the log of track-session-changes ---
// The logs go in the real state folder, because vale is a mise shim that
// needs the real HOME. A session id of this run keeps them apart.
const testId = `lint-prose-test-${process.pid}`;
const logs: string[] = [];
/** Appends a log line as track-session-changes writes it. */
function logLine(agent: string, session: string, tool: string, file: string, extra = {}) {
  const { status, end } = { status: "M", end: new Date(), ...extra };
  const dir = `${os.homedir()}/.local/state/agent-changes/${agent}`;
  fs.mkdirSync(dir, { recursive: true });
  const log = `${dir}/${session}.tsv`;
  if (!logs.includes(log)) logs.push(log);
  const time = end.toISOString();
  fs.appendFileSync(log, `${[time, time, tool, status, "", file, "1", "", ""].join("\t")}\n`);
}

await check("shellFiles: keeps the named prose files that the call logged", async () => {
  const session = `${testId}-files`;
  const since = Date.now();
  logLine("claude", session, "Bash", `${tmp}/old.md`, { end: new Date(since - 1000) });
  for (const file of ["a.md", "a.md", "gone.md", "b.org", "other.md", "notes.log"])
    logLine("claude", session, "Bash", `${tmp}/${file}`, file === "gone.md" ? { status: "D" } : {});
  logLine("claude", session, "Edit", `${tmp}/edit.md`);
  logLine("claude", session, "Bash", "", { status: "C" });
  const text = "sed -i s/x/y/ a.md b.org gone.md old.md edit.md notes.log";
  const log = { home: os.homedir(), agent: "claude", session };
  assert.deepEqual(await shellFiles(nodeIo(), log, "Bash", since, text), [
    `${tmp}/a.md`,
    `${tmp}/b.org`,
  ]);
  for (const bad of [{ session: "../x" }, { session: `${testId}-none` }, { home: "" }])
    assert.deepEqual(await shellFiles(nodeIo(), { ...log, ...bad }, "Bash", since, text), []);
});

const bash = (file: string, session: string) => ({
  hook_event_name: "PostToolUse",
  session_id: session,
  tool_name: "Bash",
  tool_input: { command: `python3 edit.py ${path.basename(file)}` },
});
const shellMd = write(`${tmp}/shell.md`, `${long}\n`);
logLine("codex", `${testId}-codex`, "Bash", shellMd);
const since = String(Date.now() - 1000);
await expect(
  "a Bash payload lints the prose files of its log lines",
  run(bash(shellMd, `${testId}-codex`), {}, [since]),
  2,
  "shell.md:1:",
);
await expect(
  "a Bash payload without a time is left alone",
  run(bash(shellMd, `${testId}-codex`)),
  0,
);
await expect(
  "a Bash payload with no log line is left alone",
  run(bash(longMd, `${testId}-codex`), {}, [since]),
  0,
);

// --- Only the changed paragraphs (a git repo) ---
const repo = `${tmp}/repo`;
fs.mkdirSync(repo);
const git = (...args: string[]) =>
  spawnSync("git", args, {
    cwd: repo,
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "test",
      GIT_AUTHOR_EMAIL: "test@example.com",
      GIT_COMMITTER_NAME: "test",
      GIT_COMMITTER_EMAIL: "test@example.com",
      // Turn off the format-staged-files pre-commit hook from
      // ~/.config/git/config, so each commit holds the fixture text.
      GIT_CONFIG_COUNT: "1",
      GIT_CONFIG_KEY_0: "hook.format-staged-files.enabled",
      GIT_CONFIG_VALUE_0: "false",
    },
  });
git("init", "-q");
// An old long paragraph over two lines, then a short one.
const old = write(`${repo}/old.md`, `${long}\nStill the old paragraph.\n\nShort.\n`);
git("add", "old.md");
ran = run(edit(old));
await expect("before the first commit a file is checked whole", ran, 2, "old.md:1:");
git("commit", "-q", "-m", "old");

write(old, `${long}\nStill the old paragraph.\n\nShort, and changed.\n`);
ran = run(edit(old));
await expect("an old long paragraph that did not change is not reported", ran, 0);

write(old, `${long}\nThe old paragraph, changed on its second line.\n\nShort.\n`);
ran = run(edit(old));
await expect("a change on a later line of a long paragraph reports it", ran, 2, "old.md:1:");

git("checkout", "-q", "--", "old.md");
const five = write(`${repo}/five.md`, "One. Two. Three. Four. Five.\n");
git("add", "five.md");
git("commit", "-q", "-m", "five");
write(five, "One. Two. Three. Four. Five. Six.\n");
ran = run(
  edit(five, {
    tool_input: {
      file_path: five,
      old_string: "Five.",
      new_string: "Five. Six.",
    },
  }),
);
await expect("an Edit that adds a 6th sentence to a paragraph is blocked", ran, 2, "five.md:1:");

ran = run(edit(write(`${repo}/new.md`, `${long}\n`)));
await expect("an untracked file is checked whole", ran, 2, "new.md:1:");

// A deletion marks the line before it, so a paragraph that lost a line counts.
write(old, `${long}\n\nShort.\n`);
ran = run(edit(old));
await expect("a deleted line marks its paragraph as changed", ran, 2, "old.md:1:");

// The git config of the user must not change what the hook reads.
write(`${repo}/.git/info/attributes`, "old.md diff=last\n");
for (const [key, value] of [
  ["diff.external", "true"],
  ["color.ui", "always"],
  ["diff.last.textconv", "tail -n 1"],
] as const)
  await expect(
    `a git config with ${key} still reports a changed paragraph`,
    run(edit(old), { GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: key, GIT_CONFIG_VALUE_0: value }),
    2,
    "old.md:1:",
  );
const config = (...pairs: [string, string][]) =>
  Object.fromEntries([
    ["GIT_CONFIG_COUNT", String(pairs.length)],
    ...pairs.flatMap(([key, value], i) => [
      [`GIT_CONFIG_KEY_${i}`, key],
      [`GIT_CONFIG_VALUE_${i}`, value],
    ]),
  ]) as Record<string, string>;
await expect(
  "a binary diff driver still reports a changed paragraph",
  run(edit(old), config(["diff.last.binary", "true"], ["diff.last.textconv", "cat"])),
  2,
  "old.md:1:",
);
const between = write(`${repo}/between.md`, `A.\n\n${long}\n\nB.\n`);
git("add", "between.md");
git("commit", "-q", "-m", "between", "--", "between.md");
write(between, `A2.\n\n${long}\n\nB2.\n`);
await expect(
  "diff.interHunkContext does not report an old paragraph between two changes",
  run(edit(between), config(["diff.interHunkContext", "5"])),
  0,
);

fs.symlinkSync("old.md", `${repo}/link.md`);
git("add", "link.md");
git("commit", "-q", "-m", "link", "--", "link.md");
ran = run(edit(`${repo}/link.md`));
await expect("an edit through a tracked symlink reports the target", ran, 2, "link.md:1:");
git("checkout", "-q", "--", "old.md");

// The hook skips a link when it skips the target.
const scratch = `${tmp}/scratch`;
const off = `${tmp}/off`;
for (const dir of [scratch, off]) {
  fs.mkdirSync(dir);
  write(`${dir}/target.md`, `${long}\n`);
  fs.symlinkSync(`${dir}/target.md`, `${repo}/${path.basename(dir)}.md`);
}
git("init", "-q", off);
git("-C", off, "config", "agent-hook.lint-prose.enabled", "false");
await expect(
  "a link to a file under $TMPDIR is skipped",
  run(edit(`${repo}/scratch.md`), { TMPDIR: scratch }),
  0,
);
await expect(
  "a link into a repository with the hook off is skipped",
  run(edit(`${repo}/off.md`)),
  0,
);

// As a glob, the name of the first file also matches the second one.
const glob = write(`${repo}/a[b].md`, `${long}\n`);
const other = write(`${repo}/ab.md`, "Short.\n");
git("add", "a[b].md", "ab.md");
git("commit", "-q", "-m", "glob");
write(other, "Short, and changed.\n");
ran = run(edit(glob));
await expect("a change in a file that the name matches as a glob does not count", ran, 0);

// --- Once per session ---
// The record goes in $TMPDIR. A directory of its own keeps the fixtures in
// $tmp outside $TMPDIR, which the hook skips.
const state = `${tmp}/state`;
fs.mkdirSync(state);
const repeat = `${tmp}/repeat.md`;
const session = (id: string) => run(edit(repeat, { session_id: id }), { TMPDIR: state });
write(repeat, `${long}\n`);
await expect("a session blocks on an alert the first time", session("a"), 2, "repeat.md:1:");
await expect("a repeat goes to the user, not blocked", session("a"), 1, "blocked on before");
write(repeat, `\n${long}\n`);
await expect("a paragraph that only moved is still a repeat", session("a"), 1, "repeat.md:2:");
write(repeat, `\n${long} Seven.\n`);
await expect(
  "a changed paragraph that is still too long blocks again",
  session("a"),
  2,
  "repeat.md:2:",
);
await expect("another session blocks on the same alert", session("b"), 2, "repeat.md:2:");
await expect(
  "a session id with other characters keeps no record",
  run(edit(repeat, { session_id: "../x" }), { TMPDIR: state }),
  2,
  "repeat.md:2:",
);
// An HTML page often has no blank line, so the text of an alert ends at a tag.
const page = `${tmp}/page.html`;
const html = (first: string, item: string, last: string) =>
  write(
    page,
    `<section>\n<h2>A</h2>\n<p>${first}</p>\n<table>\n<tr><td>${words(401)}</td></tr>\n<tr><td>${item}</td></tr>\n</table>\n</section>\n<section>\n<h2>B</h2>\n<p>${last}</p>\n</section>\n`,
  );
const pageRun = () => run(edit(page, { session_id: "a" }), { TMPDIR: state });
html(long, "Item.", "Last.");
ran = pageRun();
await expect("HTML: a long section is blocked the first time", ran, 2, "SectionWords");
await check("HTML: a long paragraph is blocked the first time", () =>
  assert.match(ran.out, /page\.html:3:.*ParagraphLength/),
);
html(long, "Item.", "Last, and changed.");
await expect("HTML: a change in another section is still a repeat", pageRun(), 1, "SectionWords");
write(
  page,
  fs
    .readFileSync(page, "utf8")
    .replace("<td>Item.</td>", "\n  <td\n    >Item.</td\n  >\n")
    .replace(/<p>(One.*)<\/p>/, "<p>\n  $1</p\n>"),
);
ran = pageRun();
await expect("HTML: a formatter that wraps the lines is still a repeat", ran, 1, "SectionWords");
html(long, "Item, and changed.", "Last, and changed.");
ran = pageRun();
await expect("HTML: a change in the long section blocks again", ran, 2, "SectionWords");
await check("HTML: a change after a long paragraph does not block on it again", () =>
  assert.doesNotMatch(ran.out, /ParagraphLength/),
);
// Vale names a line of the text, which can be a later line of the block, and counts no code.
const big = `<p>${words(140)}</p>\n`.repeat(3);
for (const [what, before, after, status] of [
  [
    "a new first sentence blocks again",
    `<p>${long}</p>`,
    `<p>${long.replace("One", "New")}</p>`,
    2,
  ],
  [
    "a change in a long paragraph after another one on its line blocks again",
    `<p>Hi.</p><p>${words(151)}</p>`,
    `<p>Hi.</p><p>${words(155)}</p>`,
    2,
  ],
  [
    "a change in a long paragraph with code before another one blocks again",
    `<p>${words(151)} <code>a b c</code></p><p>${words(150)}</p>`,
    `<p>New ${words(150)} <code>a b c</code></p><p>${words(150)}</p>`,
    2,
  ],
  [
    "a change on a later line of a long paragraph blocks again",
    `<p>This is\n${words(151)}</p>`,
    `<p>This is\n${words(155)}</p>`,
    2,
  ],
  [
    "a change after a tag in a comment or an attribute blocks again",
    `<p>One. Two. <!-- <p> --><a title="<p>">Three</a>. Four. Five. Six.</p>`,
    `<p>One. Two. <!-- <p> --><a title="<p>">Three</a>. Four. Five. New.</p>`,
    2,
  ],
  [
    "a change after emoji on the line blocks again",
    `<p>${"\u{1F600}".repeat(8)}</p><p>${long}</p>`,
    `<p>${"\u{1F600}".repeat(8)}</p><p>${long} New.</p>`,
    2,
  ],
  [
    "an opening tag on its own line is a repeat",
    `<p>${words(151)}</p>`,
    `<p>\n${words(151)}</p>`,
    1,
  ],
  [
    "a change under the next heading is a repeat",
    `<h2>A</h2>\n${big}<h2>B</h2>\n<p>Last.</p>`,
    `<h2>A</h2>\n${big}<h2>B</h2>\n<p>Changed.</p>`,
    1,
  ],
  [
    "a change around a section without a heading is a repeat",
    `<header>Top.</header>\n<section>\n${big}</section>\n<p>Last.</p>`,
    `<header>New.</header>\n<section>\n${big}</section>\n<p>Changed.</p>`,
    1,
  ],
  [
    "a change after a section with bare text is a repeat",
    `<section>${long}</section>\n<p>Last.</p>`,
    `<section>${long}</section>\n<p>Changed.</p>`,
    1,
  ],
] as const) {
  const compact = `${tmp}/compact-${what.replaceAll(" ", "-")}.html`;
  const again = (text: string) =>
    run(edit(write(compact, `${text}\n`), { session_id: "a" }), { TMPDIR: state });
  await expect(`HTML: ${what}: first`, again(before), 2, ".html:");
  await expect(`HTML: ${what}`, again(after), status, ".html:");
}
await check("the record is in $TMPDIR, one file for each session", () =>
  assert.deepEqual(fs.readdirSync(state).sort(), ["lint-prose-a", "lint-prose-b"]),
);
await expect(
  "a record that cannot be written does not lose the alert",
  run(edit(repeat, { session_id: "a" }), { TMPDIR: `${tmp}/gone` }),
  2,
  "repeat.md:2:",
);

// --- A Vale failure does not block ---
// A copy of the Vale config with a rule Vale cannot load.
fs.cpSync(valeDir, `${tmp}/broken`, { recursive: true });
write(`${tmp}/broken/styles/Writing/ParagraphLength.yml`, "extends: nonsense\n");
await expect(
  "a broken rule is reported to the user, not blocked",
  run(edit(longMd), { LINT_PROSE_VALE_DIR: `${tmp}/broken` }),
  1,
  "Vale failed",
);
await expect(
  "a missing Vale config is reported to the user, not blocked",
  run(edit(longMd), { LINT_PROSE_VALE_DIR: `${tmp}/missing` }),
  1,
  "just chezmoi",
);

// --- Skips ---
await expect(
  "a file that is not prose is skipped",
  run(edit(write(`${tmp}/notes.log`, `${long}\n`))),
  0,
);
await expect(
  "CLAUDE_LINT_DISABLE=prose turns the hook off",
  run(edit(longMd), { CLAUDE_LINT_DISABLE: "prose" }),
  0,
);
await expect(
  "CLAUDE_LINT_DISABLE=all turns the hook off",
  run(edit(longMd), { CLAUDE_LINT_DISABLE: "yaml,all" }),
  0,
);
// A mise shim with no version set: on PATH, but it fails when run.
fs.mkdirSync(`${tmp}/bin`);
write(
  `${tmp}/bin/vale`,
  '#!/bin/sh\necho "mise ERROR No version is set for shim: vale" >&2\nexit 1\n',
);
fs.chmodSync(`${tmp}/bin/vale`, 0o755);
await expect(
  "a vale shim that cannot run is skipped",
  run(edit(longMd), { PATH: `${tmp}/bin:${process.env.PATH}` }),
  0,
);
const throwaway = write("/tmp/lint-prose-test-throwaway.md", `${long}\n`);
await expect("a throwaway file under /tmp is skipped", run(edit(throwaway)), 0);
fs.rmSync(throwaway);
await expect(
  "a file next to TMPDIR with the same name prefix is checked",
  run(edit(longMd), { TMPDIR: `${tmp}/lo` }),
  2,
  "long.md:3:",
);
await expect("a file that does not exist is skipped", run(edit(`${tmp}/gone.md`)), 0);

// --- pi.ts and hooks/register.ts, with stubs over the real files ---

process.env.LINT_PROSE_VALE_DIR = valeDir;
delete process.env.CLAUDE_LINT_DISABLE;
process.env.TMPDIR = state;
const adapter = write(`${tmp}/adapter.md`, `${long}\n`);
const clean = write(`${tmp}/clean.md`, "Short.\n");

const notices: string[] = [];
const ctx = {
  cwd: tmp,
  sessionManager: { getSessionId: () => `${testId}-pi` },
  ui: { notify: (text: string) => notices.push(text) },
};
/**
 * Loads an extension; returns a function that calls its tool_call handler,
 * then `during`, the tool, then its tool_result handler.
 */
function caller(load: typeof extension) {
  type Handler = (event: unknown, ctx: unknown) => unknown;
  const handlers: Record<string, Handler> = {};
  load({ on: (name: string, on: Handler) => (handlers[name] = on) } as never);
  let id = 0;
  return (toolName: string, input: object, isError = false, during = () => {}, extra = {}) => {
    const toolCallId = String((id += 1));
    handlers.tool_call?.({ toolName, input, toolCallId }, ctx);
    during();
    return handlers.tool_result?.(
      {
        toolName,
        toolCallId,
        input,
        content: [{ type: "text", text: "written" }],
        isError,
        ...extra,
      },
      ctx,
    ) as Promise<
      { content: { text: string }[]; isError: boolean; structuredContent?: unknown } | undefined
    >;
  };
}
const piCall = caller(extension);
await check("pi.ts: appends the alerts and marks an error", async () => {
  const result = await piCall("write", { path: "adapter.md" });
  assert.equal(result?.isError, true);
  assert.equal(result?.content[0]?.text, "written");
  assert.match(result?.content[1]?.text ?? "", /adapter\.md:1:.*ParagraphLength/);
});
await check("pi.ts: a repeat goes to a notification", async () => {
  assert.equal(await piCall("edit", { path: adapter }), undefined);
  assert.match(notices[0] ?? "", /blocked on before/);
});
await check("pi.ts: leaves a clean file, a failed call, and other tools alone", async () => {
  assert.equal(await piCall("write", { path: clean }), undefined);
  write(`${tmp}/failed.md`, `${long}\n`);
  assert.equal(await piCall("edit", { path: "failed.md" }, true), undefined);
  assert.equal(await piCall("read", { path: "failed.md" }), undefined);
});
await check("pi.ts: resolves a leading @ and ~ as the pi file tools do", async () => {
  for (const [name, input] of [
    ["at.md", "@at.md"],
    ["home.md", `~/${path.basename(tmp)}/home.md`],
  ] as const) {
    write(`${tmp}/${name}`, `${long}\n`);
    const result = await piCall("write", { path: input });
    assert.ok(result?.content[1]?.text.includes(`${tmp}/${name}:1:`), `no alert for ${input}`);
  }
});
await check("pi.ts: keeps the structured content of the result", async () => {
  write(`${tmp}/structured.md`, `${long}\n`);
  const structuredContent = { lines: 1 };
  const result = await piCall("write", { path: "structured.md" }, false, undefined, {
    structuredContent,
  });
  assert.deepEqual(result?.structuredContent, structuredContent);
});
await check("pi.ts: a bash call, also a failed one, lints the files of its log lines", async () => {
  const file = write(`${tmp}/pi-bash.md`, `${long}\n`);
  const result = await piCall("bash", { command: "sed -i s/a/b/ pi-bash.md" }, true, () =>
    logLine("pi", `${testId}-pi`, "bash", file),
  );
  assert.equal(result?.isError, true);
  assert.match(result?.content[1]?.text ?? "", /pi-bash\.md:1:.*ParagraphLength/);
});
await check("pi.ts: a bash line from before the call is left alone", async () => {
  const file = write(`${tmp}/pi-old.md`, `${long}\n`);
  logLine("pi", `${testId}-pi`, "bash", file, { end: new Date(Date.now() - 1000) });
  assert.equal(await piCall("bash", { command: "cat pi-old.md" }), undefined);
});

const ompCall = caller(ompExtension);
await check("omp.ts: lints each file of a multi-file edit", async () => {
  write(`${tmp}/omp.md`, `${long}\n`);
  const result = await ompCall("edit", { paths: ["clean.md", "omp.md"] });
  assert.equal(result?.isError, true);
  assert.match(result?.content[1]?.text ?? "", /omp\.md:1:.*ParagraphLength/);
});
await check("omp.ts: lints the one file of an edit once, and leaves a failed call", async () => {
  write(`${tmp}/omp-one.md`, `${long}\n`);
  const result = await ompCall("edit", { path: "omp-one.md", paths: ["omp-one.md"] });
  assert.equal(result?.content[1]?.text.match(/omp-one\.md:1:/g)?.length, 1);
  write(`${tmp}/omp-failed.md`, `${long}\n`);
  assert.equal(await ompCall("edit", { paths: ["omp-failed.md"] }, true), undefined);
});
await check("omp.ts: removes a leading @ only before an absolute path, as omp does", async () => {
  write(`${tmp}/omp-at.md`, `${long}\n`);
  write(`${tmp}/@omp-at.md`, "Short.\n");
  assert.equal(await ompCall("write", { path: "@omp-at.md" }), undefined);
  for (const input of [`@${tmp}/omp-at.md`, `@~/${path.basename(tmp)}/omp-at.md`]) {
    write(`${tmp}/omp-at.md`, `${input} ${long}\n`);
    const result = await ompCall("write", { path: input });
    assert.ok(result?.content[1]?.text.includes("/omp-at.md:1:"), `no alert for ${input}`);
  }
});
await check("omp.ts: an eval call lints the files of its log lines", async () => {
  const file = write(`${tmp}/omp-eval.md`, `${long}\n`);
  const result = await ompCall("eval", { code: "open('omp-eval.md', 'w')" }, false, () =>
    logLine("omp", `${testId}-pi`, "eval", file),
  );
  assert.match(result?.content[1]?.text ?? "", /omp-eval\.md:1:/);
});

type Hook = (...args: unknown[]) => Promise<unknown>;
let modHook: Hook | undefined;
register(
  ((_event: string, _matcher: unknown, hook: Hook) => (modHook = hook)) as never,
  {} as never,
);
const toasts: string[] = [];
const stub$ = {
  session: { id: async () => `${testId}-mod` },
  env: { get: async (name: string) => process.env[name] },
  fs: {
    stat: async (file: string) => ({
      kind: fs.statSync(file).isFile() ? "file" : "dir",
      realPath: fs.realpathSync(file),
    }),
    read: async (file: string) => fs.readFileSync(file, "utf8"),
    write: async (file: string, text: string) => fs.writeFileSync(file, text),
  },
  process: {
    run: async (argv: string[], init: { cwd: string }) => {
      const done = spawnSync(argv[0]!, argv.slice(1), {
        cwd: init.cwd,
        encoding: "utf8",
      });
      if (done.error) throw done.error;
      return {
        exitCode: done.status ?? 1,
        stdout: done.stdout,
        stderr: done.stderr,
      };
    },
  },
  ui: {
    notify: async (text: string) => {
      toasts.push(text);
      return { isSent: true };
    },
  },
};
const result = { result: "ok", text: "written" };
const modCall = (file: string, next: unknown = result) =>
  modHook?.(stub$, { tool: "Write", file_path: file }, async () => next) as Promise<{
    text: string;
    context?: string[];
  }>;
await check("register.ts: adds the alerts as context", async () => {
  const done = await modCall(adapter);
  assert.equal(done.text, "written");
  assert.match(done.context?.[0] ?? "", /^Prose lint errors[\s\S]*adapter\.md:1:/);
});
await check("register.ts: a repeat goes to a notification", async () => {
  assert.equal(await modCall(adapter), result);
  assert.match(toasts[0] ?? "", /blocked on before/);
});
await check("register.ts: passes a clean result, a deny, and an error through", async () => {
  assert.equal(await modCall(clean), result);
  const denied = { deny: "no" };
  assert.equal(await modCall(`${tmp}/failed.md`, denied), denied);
  const failed = { isError: true, text: "no match" };
  assert.equal(await modCall(`${tmp}/failed.md`, failed), failed);
});

await check("register.ts: a Bash call, also a failed one, lints the files of its log", async () => {
  const file = write(`${tmp}/mod-bash.md`, `${long}\n`);
  const failed = { isError: true, text: "exit 1" };
  const done = (await modHook?.(
    stub$,
    { tool: "Bash", command: "sh x.sh mod-bash.md" },
    async () => {
      logLine("claude", `${testId}-mod`, "Bash", file);
      return failed;
    },
  )) as { context?: string[] };
  assert.match(done.context?.[0] ?? "", /^Prose lint errors[\s\S]*mod-bash\.md:1:/);
});
await check("register.ts: a Bash line from before the call is left alone", async () => {
  const file = write(`${tmp}/mod-old.md`, `${long}\n`);
  logLine("claude", `${testId}-mod`, "Bash", file, { end: new Date(Date.now() - 1000) });
  const done = await modHook?.(
    stub$,
    { tool: "Bash", command: "cat mod-old.md" },
    async () => result,
  );
  assert.equal(done, result);
});

// The filter compares with HEAD, so the message must not say that this call made the change.
await check("the message names HEAD for a paragraph that an earlier call changed", async () => {
  const file = write(`${repo}/earlier.md`, "Short.\n\nOther.\n");
  git("add", "earlier.md");
  git("commit", "-q", "-m", "earlier", "--", "earlier.md");
  write(file, `${long}\n\nOther.\n`);
  // This call changes only the last paragraph.
  const last = () => write(file, `${long}\n\nOther, and changed.\n`);
  last();
  const mod = (await modCall(file)).context?.[0] ?? "";
  const pi = (await piCall("edit", { path: file }, false, last))?.content[1]?.text ?? "";
  for (const text of [mod, pi]) {
    assert.match(text, /earlier\.md:1:/);
    assert.match(text, /paragraphs that differ from git HEAD/);
    assert.doesNotMatch(text, /(this call|it) changed/);
  }
});

for (const log of logs) fs.rmSync(log, { force: true });
fs.rmSync(tmp, { recursive: true });
if (failures) {
  console.error(`${failures} failed`);
  process.exitCode = 1;
} else console.log("all pass");
