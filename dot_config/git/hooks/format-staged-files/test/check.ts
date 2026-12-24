/**
 * Self-check for ../main.ts: real commits in a temporary repository, with the
 * hook commands from dot_config/git/config set through GIT_CONFIG_* variables.
 * HOME is a temporary folder that links to the hook folders of this repo, so
 * the check runs this source and not the deployed copy.
 *
 * Run: node test/check.ts, from the hook folder. Needs git and oxfmt; the
 * Org case also needs Emacs, and the Terraform case terraform. Each skips
 * alone without its program.
 */

import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const here = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const repo = path.resolve(here, "../../../..");

let failures = 0;
function check(what: string, run: () => void) {
  try {
    run();
  } catch (error) {
    failures += 1;
    console.error(`FAIL ${what}\n  ${(error as Error).message}`);
  }
}

// The fixture lives under $HOME, because the formatters skip /tmp and $TMPDIR.
const tmp = fs.mkdtempSync(path.join(os.homedir(), ".format-staged-test."));
const home = `${tmp}/home`;
for (const [link, target] of [
  [".config/git/hooks/format-staged-files", here],
  [".claude/hooks/format-code", `${repo}/dot_claude/hooks/format-code`],
]) {
  fs.mkdirSync(path.dirname(`${home}/${link}`), { recursive: true });
  fs.symlinkSync(target!, `${home}/${link}`);
}
// Git parses the value, as it does for ~/.config/git/config: a `;` outside
// quotes starts a comment.
const hook = (name: string) => {
  const command = spawnSync(
    "git",
    ["config", "--file", `${repo}/dot_config/git/config`, "--get", `hook.${name}.command`],
    { encoding: "utf8" },
  ).stdout.trim();
  assert.ok(command, `no ${name} command in dot_config/git/config`);
  return command;
};

// No agent variable from the session that runs this check.
const base: Record<string, string | undefined> = { ...process.env };
for (const name of ["CLAUDECODE", "PI_CODING_AGENT", "OMPCODE", "CODEX_THREAD_ID"])
  delete base[name];
Object.assign(base, {
  HOME: home,
  GIT_AUTHOR_NAME: "test",
  GIT_AUTHOR_EMAIL: "test@example.com",
  GIT_COMMITTER_NAME: "test",
  GIT_COMMITTER_EMAIL: "test@example.com",
  GIT_CONFIG_COUNT: "4",
  GIT_CONFIG_KEY_0: "hook.format-staged-files.event",
  GIT_CONFIG_VALUE_0: "pre-commit",
  GIT_CONFIG_KEY_1: "hook.format-staged-files.command",
  GIT_CONFIG_VALUE_1: hook("format-staged-files"),
  GIT_CONFIG_KEY_2: "hook.format-staged-files-post.event",
  GIT_CONFIG_VALUE_2: "post-commit",
  GIT_CONFIG_KEY_3: "hook.format-staged-files-post.command",
  GIT_CONFIG_VALUE_3: hook("format-staged-files-post"),
});
// A mise shim reads the config under the real HOME, and under the fixture HOME
// it fails on the trust check before it falls back to the next program on
// PATH. Without the shims, each program resolves to its real binary.
base.PATH = base
  .PATH!.split(":")
  .filter((dir) => !dir.endsWith("/mise/shims"))
  .join(":");
for (const program of ["git", "oxfmt"])
  if (spawnSync(program, ["--version"], { env: base }).error) {
    console.log(`SKIP no ${program} on PATH outside the mise shims`);
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exit(0);
  }
const work = `${tmp}/work`;
fs.mkdirSync(work);
const git = (args: string[], agent: Record<string, string> = { CLAUDECODE: "1" }, cwd = work) => {
  const ran = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    env: { ...base, ...agent },
  });
  assert.equal(ran.status, 0, `git ${args.join(" ")}: ${ran.stderr}`);
  return ran;
};
const committed = (file: string) => git(["show", `HEAD:${file}`]).stdout;
const dirty = () => git(["status", "--porcelain"]).stdout;
const write = (file: string, text: string) => fs.writeFileSync(`${work}/${file}`, text);

/** A PATH where `program` is a shell script. */
const stubPath = (program: string, script: string) => {
  const dir = fs.mkdtempSync(`${tmp}/stub.`);
  fs.writeFileSync(`${dir}/${program}`, `#!/bin/sh\n${script}\n`, { mode: 0o755 });
  return `${dir}:${base.PATH}`;
};
/** A new repository in the fixture folder, for a case that needs its own. */
const newRepo = (name: string) => {
  const dir = `${tmp}/${name}`;
  fs.mkdirSync(dir);
  git(["init", "-q"], {}, dir);
  return dir;
};

git(["init", "-q"]);
git(["commit", "-q", "--allow-empty", "-m", "init"]);

/**
 * Whether a `tail -f <file>` of a stub still runs after 5 s. Stops it then. The
 * path is in the fixture folder, so no process of another program matches.
 */
const outlives = async (file: string) => {
  const match = ["-f", `tail -f ${file}`];
  for (let i = 0; i < 50; i += 1) {
    const { status } = spawnSync("pgrep", match);
    if (status === 1) return false;
    assert.equal(status, 0, "pgrep failed");
    await new Promise((done) => setTimeout(done, 100));
  }
  spawnSync("pkill", ["-KILL", ...match]);
  return true;
};

// Formatters that hang, each with a child process that keeps running. Together
// they pass the limit of the hook: format-code stops each run by itself, after
// 20 s for oxfmt and 10 s for each file of shfmt. This commit runs beside the
// other cases, and the last cases check it. The shell writes down the end,
// because the other cases block the event loop.
const slow = newRepo("slow");
fs.writeFileSync(`${slow}/a.md`, "*   a\n");
for (let i = 0; i < 10; i += 1) fs.writeFileSync(`${slow}/${i}.sh`, "echo  a\n");
git(["add", "."], {}, slow);
const hang = `touch '${tmp}/hung'\ntail -f '${tmp}/hung' &\nwait`;
const hungStart = Date.now();
const hung = spawn(
  "sh",
  ["-c", 'git commit -q -m slow; echo "$? $(date +%s)" >"$0"', `${tmp}/hung.end`],
  {
    cwd: slow,
    env: {
      ...base,
      CLAUDECODE: "1",
      PATH: `${stubPath("shfmt", hang).split(":")[0]}:${stubPath("oxfmt", hang)}`,
    },
    stdio: "ignore",
  },
);
const hungExit = new Promise((done) => hung.on("exit", done));

// format-code stops this oxfmt after 20 s, in the middle of a write.
const half = newRepo("half");
fs.writeFileSync(`${half}/a.md`, "*   a\n");
git(["add", "."], {}, half);
const halved = spawn("git", ["commit", "-q", "-m", "half"], {
  cwd: half,
  env: {
    ...base,
    CLAUDECODE: "1",
    PATH: stubPath("oxfmt", `printf half >a.md\ntouch '${tmp}/half.on'\nexec sleep 60`),
  },
  stdio: "ignore",
});
const halfExit = new Promise((done) => halved.on("exit", done));

// oxfmt rewrites a `*` bullet to `-`.
write("new.md", "*   one\n");
git(["add", "new.md"]);
let ran = git(["commit", "-q", "-m", "new"]);
check("a staged new file is committed formatted", () =>
  assert.equal(committed("new.md"), "- one\n"),
);
check("a restage is reported on stderr", () =>
  assert.equal(ran.stderr, "format-staged-files: reformatted and restaged new.md\n"),
);
check("the tree is clean after the commit", () => assert.equal(dirty(), ""));

// Write and commit in one call, the case the PostToolUse formatters miss.
write("new.md", "*   two\n");
git(["commit", "-q", "-a", "-m", "commit -a"]);
check("commit -a formats the tracked file", () => assert.equal(committed("new.md"), "- two\n"));
check("the tree is clean after commit -a", () => assert.equal(dirty(), ""));

// `git commit <path>` commits a temporary index. The post-commit run puts the
// committed version in the real index too, so the file is not left as MM.
write("new.md", "*   path\n");
git(["commit", "-q", "-m", "path", "new.md"]);
check("commit <path> formats the file", () => assert.equal(committed("new.md"), "- path\n"));
check("the tree and the index are clean after commit <path>", () => assert.equal(dirty(), ""));
check("the post-commit run removes its record", () =>
  assert.ok(!fs.existsSync(`${work}/.git/format-staged-files`), "record file left"),
);

// All staged files go to one formatter run, and each restage is reported. A
// file name with glob characters names that file only.
write("b.md", "*   b\n");
write("[c].md", "*   c\n");
write("c.md", "*   untouched\n");
git(["--literal-pathspecs", "add", "b.md", "[c].md"]);
ran = git(["commit", "-q", "-m", "two"]);
check("several staged files are all committed formatted", () => {
  assert.equal(committed("b.md"), "- b\n");
  assert.equal(committed("[c].md"), "- c\n");
});
check("each restaged file is reported", () =>
  assert.equal(
    ran.stderr,
    "format-staged-files: reformatted and restaged [c].md\n" +
      "format-staged-files: reformatted and restaged b.md\n",
  ),
);
check("a glob name does not stage other files", () => assert.equal(dirty(), "?? c.md\n"));
fs.rmSync(`${work}/c.md`);

// /toggle-hook turns off the agent hooks only, not this commit-time format.
write("new.md", "*   toggled\n");
git(["commit", "-q", "-a", "-m", "toggled"], {
  CLAUDECODE: "1",
  AGENT_HOOKS_DISABLE: "format-code",
});
check("AGENT_HOOKS_DISABLE does not turn off the commit-time format", () =>
  assert.equal(committed("new.md"), "- toggled\n"),
);

// /toggle-hook --repo turns off the commit-time format too.
git(["config", "agent-hook.format-code.oxfmt", "false"]);
write("new.md", "*   repo off\n");
git(["commit", "-q", "-a", "-m", "repo off"], { CLAUDECODE: "1" });
check("agent-hook.format-code.oxfmt false keeps the file as staged", () =>
  assert.equal(committed("new.md"), "*   repo off\n"),
);
git(["config", "--unset", "agent-hook.format-code.oxfmt"]);

// A file with unstaged changes stays as staged, and the unstaged part stays out.
write("new.md", "*   three\n");
git(["add", "new.md"]);
write("new.md", "*   three\n*   unstaged\n");
git(["commit", "-q", "-m", "partial"]);
check("a partly staged file is committed as staged", () =>
  assert.equal(committed("new.md"), "*   three\n"),
);
check("the unstaged change stays in the tree", () =>
  assert.equal(fs.readFileSync(`${work}/new.md`, "utf8"), "*   three\n*   unstaged\n"),
);
git(["checkout", "-q", "--", "new.md"]);

// oxfmt formats more types than the Markdown of the cases above.
write("a.toml", "a  =  1\n");
git(["add", "a.toml"]);
git(["commit", "-q", "-m", "toml"]);
check("a .toml file is committed formatted", () => assert.equal(committed("a.toml"), "a = 1\n"));

if (spawnSync("emacs", ["--version"], { env: base }).error)
  console.log("SKIP no emacs on PATH: Org case");
else {
  write("t.org", "| a | bbbb |\n| cccc | d |\n");
  git(["add", "t.org"]);
  git(["commit", "-q", "-m", "org"]);
  check("an Org table is committed aligned", () =>
    assert.equal(committed("t.org").split("\n")[0], "| a    | bbbb |"),
  );
}

if (spawnSync("terraform", ["version"], { env: base }).error)
  console.log("SKIP no terraform on PATH: Terraform case");
else {
  write("main.tf", "a   = 1\nbb = 2\n");
  git(["add", "main.tf"]);
  git(["commit", "-q", "-m", "tf"]);
  check("a Terraform file is committed formatted", () =>
    assert.equal(committed("main.tf"), "a  = 1\nbb = 2\n"),
  );
}

// A file no formatter handles is committed as it is, and not reported.
write("a.txt", "x  =  1\n");
git(["add", "a.txt"]);
ran = git(["commit", "-q", "-m", "txt"]);
check("a file no formatter handles is unchanged", () =>
  assert.equal(committed("a.txt"), "x  =  1\n"),
);
check("an unchanged file is not reported", () => assert.equal(ran.stderr, ""));

// A symlink is committed as it is.
fs.symlinkSync("new.md", `${work}/link.md`);
git(["add", "link.md"]);
git(["commit", "-q", "-m", "link"]);
check("a symlink stays a symlink", () =>
  assert.ok(fs.lstatSync(`${work}/link.md`).isSymbolicLink()),
);

// Each agent turns the hook on; a commit with none of them is not formatted.
for (const [name, value] of [
  ["PI_CODING_AGENT", "true"],
  ["OMPCODE", "1"],
  ["CODEX_THREAD_ID", "019a0000-0000-7000-8000-000000000000"],
] as const) {
  write("new.md", `*   ${name}\n`);
  git(["commit", "-q", "-a", "-m", name], { [name]: value });
  check(`${name} turns the hook on`, () => assert.equal(committed("new.md"), `- ${name}\n`));
}
write("new.md", "*   four\n");
git(["commit", "-q", "-a", "-m", "no agent"], {});
check("a commit outside an agent is not formatted", () =>
  assert.equal(committed("new.md"), "*   four\n"),
);

// A commit-msg hook stops the commit, so the record of the pre-commit run stays.
// A later commit without a pre-commit run must not act on it.
write("other.txt", "one\n");
git(["add", "other.txt"]);
git(["commit", "-q", "-m", "other"]);
write("new.md", "*   staged\n");
git(["add", "new.md"]);
fs.writeFileSync(`${work}/.git/hooks/commit-msg`, "#!/bin/sh\nexit 1\n", { mode: 0o755 });
check("the commit-msg hook stops the commit", () =>
  assert.throws(() => git(["commit", "-q", "-a", "-m", "stopped"])),
);
fs.rmSync(`${work}/.git/hooks/commit-msg`);
write("other.txt", "two\n");
git(["commit", "-q", "--no-verify", "-m", "other", "other.txt"]);
check("a stale record does not unstage a file", () =>
  assert.equal(git(["show", ":new.md"]).stdout, "*   staged\n"),
);
git(["reset", "-q", "--hard"]);

// The own pre-commit hook of the repository runs after this one, and changes
// and restages the same file.
write("new.md", "*   path\n");
fs.writeFileSync(
  `${work}/.git/hooks/pre-commit`,
  "#!/bin/sh\necho more >>new.md\ngit add new.md\n",
  {
    mode: 0o755,
  },
);
git(["commit", "-q", "-m", "restaged", "new.md"]);
fs.rmSync(`${work}/.git/hooks/pre-commit`);
check("a restage by a later hook leaves the index clean", () => {
  assert.equal(committed("new.md"), "- path\nmore\n");
  assert.equal(dirty(), "");
});
git(["reset", "-q", "--hard"]);

// Another process, such as a `git status`, holds the lock of the index for a moment.
write("new.md", "*   moment\n");
git(["add", "new.md"]);
const lock = `${work}/.git/index.lock`;
const release = spawn(
  "sh",
  ["-c", 'until [ -f "$0" ]; do sleep 0.05; done; sleep 0.5; rm -f "$0"', lock],
  { stdio: "ignore" },
);
git(["commit", "-q", "-m", "moment"], {
  CLAUDECODE: "1",
  PATH: stubPath("oxfmt", `touch '${lock}'; echo '- moment' >new.md`),
});
release.kill();
fs.rmSync(lock, { force: true });
check("a restage waits for a short lock of the index", () => {
  assert.equal(committed("new.md"), "- moment\n");
  assert.equal(dirty(), "");
});
git(["reset", "-q", "--hard"]);

// While the lock is held, one file gets a later edit and another a new staged version.
for (const name of ["edited.md", "staged.md", "same.md"]) write(name, "*   a\n");
git(["add", "edited.md", "staged.md", "same.md"]);
const during = spawn(
  "sh",
  [
    "-c",
    `until [ -f "$0" ]; do sleep 0.05; done; sleep 0.5; echo later >>edited.md
blob=$(echo other | git hash-object -w --stdin)
cp .git/index .git/other
GIT_INDEX_FILE=.git/other git update-index --cacheinfo "100644,$blob,staged.md"
mv .git/other .git/index; rm -f "$0"`,
    lock,
  ],
  { cwd: work, env: base, stdio: "ignore" },
);
ran = git(["commit", "-q", "-m", "during"], {
  CLAUDECODE: "1",
  PATH: stubPath(
    "oxfmt",
    `touch '${lock}'; for f in edited staged same; do echo '- a' >$f.md; done`,
  ),
});
during.kill();
fs.rmSync(lock, { force: true });
check("a change made during the wait for the lock is not restaged", () => {
  assert.equal(committed("edited.md"), "*   a\n");
  assert.equal(fs.readFileSync(`${work}/edited.md`, "utf8"), "- a\nlater\n");
  assert.equal(committed("staged.md"), "other\n");
  assert.equal(committed("same.md"), "- a\n");
  assert.equal(ran.stderr, "format-staged-files: reformatted and restaged same.md\n");
});
git(["reset", "-q", "--hard"]);

// A clean filter fails on a path that contains `.lock`. That is not a held lock.
write(".git/info/attributes", "x.lock.md filter=once\n");
git(["config", "filter.once.required", "true"]);
git(["config", "filter.once.clean", `echo run >>'${tmp}/runs'; test ! -f '${tmp}/fail' && cat`]);
write("x.lock.md", "*   a\n");
git(["add", "x.lock.md"]);
fs.rmSync(`${tmp}/runs`);
git(["commit", "-q", "-m", "filter"], {
  CLAUDECODE: "1",
  PATH: stubPath("oxfmt", `touch '${tmp}/fail'; echo '- a' >x.lock.md`),
});
fs.rmSync(`${tmp}/fail`);
check("a git add that fails for another reason is not repeated", () => {
  assert.equal(committed("x.lock.md"), "*   a\n");
  const runs = fs.readFileSync(`${tmp}/runs`, "utf8").split("\n").length - 1;
  assert.ok(runs < 5, `the filter ran ${runs} times`);
});
fs.rmSync(`${work}/.git/info/attributes`);
git(["reset", "-q", "--hard"]);

// Another process keeps the lock of the index, so `git add` fails.
write("new.md", "*   locked\n");
git(["add", "new.md"]);
ran = git(["commit", "-q", "-m", "locked"], {
  CLAUDECODE: "1",
  PATH: stubPath("oxfmt", `touch '${work}/.git/index.lock'; echo '- locked' >new.md`),
});
fs.rmSync(`${work}/.git/index.lock`);
check("a failed restage is not reported as restaged", () => {
  assert.equal(committed("new.md"), "*   locked\n");
  assert.equal(ran.stderr, "");
});
git(["reset", "-q", "--hard"]);

// A relative GIT_DIR, which `git --git-dir=.git` sets, does not hide the
// repository key from a file in a subfolder.
git(["config", "agent-hook.format-code.oxfmt", "false"]);
fs.mkdirSync(`${work}/sub`);
write("sub/a.md", "*   a\n");
git(["add", "sub/a.md"]);
git(["--git-dir=.git", "--work-tree=.", "commit", "-q", "-m", "git-dir"]);
check("the repository key applies with a relative GIT_DIR", () =>
  assert.equal(committed("sub/a.md"), "*   a\n"),
);
git(["config", "--unset", "agent-hook.format-code.oxfmt"]);

// The name of the repository folder ends in a space.
const spaced = newRepo("space ");
fs.writeFileSync(`${spaced}/a.md`, "*   a\n");
git(["add", "a.md"], {}, spaced);
git(["commit", "-q", "-m", "space"], { CLAUDECODE: "1" }, spaced);
check("a repository folder that ends in a space is formatted", () =>
  assert.equal(git(["show", "HEAD:a.md"], {}, spaced).stdout, "- a\n"),
);

// More than 1 MB of unstaged paths, the default output limit of spawnSync. The
// partly staged file is last in the list.
const large = newRepo("large");
const deep = ["a", "b", "c"].map((letter) => letter.repeat(200)).join("/");
fs.mkdirSync(`${large}/${deep}`, { recursive: true });
const many = Array.from({ length: 2000 }, (_, i) => `${large}/${deep}/${i}.txt`);
for (const file of many) fs.writeFileSync(file, "");
git(["add", "."], {}, large);
git(["commit", "-q", "-m", "many"], {}, large);
for (const file of many) fs.writeFileSync(file, "changed\n");
fs.writeFileSync(`${large}/z.md`, "*   staged\n");
git(["add", "z.md"], {}, large);
fs.writeFileSync(`${large}/z.md`, "*   staged\n*   unstaged\n");
git(["commit", "-q", "-m", "partial"], { CLAUDECODE: "1" }, large);
check("a partly staged file stays as staged after 1 MB of unstaged paths", () =>
  assert.equal(git(["show", "HEAD:z.md"], {}, large).stdout, "*   staged\n"),
);

// With no node on PATH the hook command stops at once, and the commit goes on.
const bin = `${tmp}/bin`;
fs.mkdirSync(bin);
fs.symlinkSync(
  spawnSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).stdout.trim(),
  `${bin}/git`,
);
write("new.md", "*   five\n");
ran = git(["commit", "-q", "-a", "-m", "no node"], {
  CLAUDECODE: "1",
  PATH: `${bin}:/usr/bin:/bin`,
});
check("a commit with no node on PATH goes on, with no output", () => {
  assert.equal(committed("new.md"), "*   five\n");
  assert.equal(ran.stderr, "");
});

await hungExit;
const [status, end] = fs.readFileSync(`${tmp}/hung.end`, "utf8").trim().split(" ").map(Number);
check("formatters that hang do not hold the commit", () => {
  assert.equal(status, 0);
  assert.equal(git(["show", "HEAD:a.md"], {}, slow).stdout, "*   a\n");
  const seconds = end! - hungStart / 1000;
  assert.ok(seconds < 60, `the commit took ${seconds} s`);
});
const hungOutlives = await outlives(`${tmp}/hung`);
check("no child process of a formatter outlives the hook", () => {
  assert.ok(fs.existsSync(`${tmp}/hung`), "no formatter started");
  assert.ok(!hungOutlives);
});

const halfStatus = await halfExit;
check("a file that a stopped formatter wrote in part is committed as staged", () => {
  assert.ok(fs.existsSync(`${tmp}/half.on`), "no formatter started");
  assert.equal(halfStatus, 0);
  assert.equal(git(["show", "HEAD:a.md"], {}, half).stdout, "*   a\n");
});

// A signal to the process group of git, as a job runner or a terminal sends it.
for (const signal of ["SIGTERM", "SIGQUIT", "SIGKILL"] as const) {
  const dir = newRepo(signal);
  const held = `${tmp}/${signal}.held`;
  fs.writeFileSync(`${dir}/a.md`, "*   a\n");
  git(["add", "."], {}, dir);
  const stopped = spawn("git", ["commit", "-q", "-m", "stopped"], {
    cwd: dir,
    detached: true,
    env: {
      ...base,
      CLAUDECODE: "1",
      PATH: stubPath("oxfmt", `touch '${held}'\ntail -f '${held}' &\nwait`),
    },
    stdio: "ignore",
  });
  for (let i = 0; i < 100 && !fs.existsSync(held); i += 1)
    await new Promise((done) => setTimeout(done, 100));
  process.kill(-stopped.pid!, signal);
  const runs = await outlives(held);
  check(`${signal} to the group of git stops the formatters`, () => {
    assert.ok(fs.existsSync(held), "no formatter started");
    assert.ok(!runs);
  });
}

fs.rmSync(tmp, { recursive: true, force: true });
if (failures) {
  console.error(`${failures} failed`);
  process.exitCode = 1;
} else console.log("all pass");
