/**
 * Git commit-msg and pre-push hook, not an agent hook. commit-msg blocks a
 * commit whose message has a `Co-Authored-By:` trailer, or whose author or
 * committer is an agent. pre-push blocks a push that adds a commit of an agent,
 * because cherry-pick, a plain rebase, and am do not run commit-msg.
 * ~/.config/git/config sets this hook for every commit, and the gate below
 * limits it to agent sessions. Git reads the message from a heredoc, `-m`,
 * `-F <file>`, or the editor into one file, so each form is checked. Design
 * notes: docs/internals/implementation.md.
 *
 * Run: node main.ts <message file>, from git as a commit-msg hook, or
 * node main.ts <remote> <url>, with the refs on stdin, as a pre-push hook.
 */

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

// The same gate as format-staged-files/main.ts. Your own commits, which can
// have a human co-author, do not get the hook.
const env = process.env;
const agent =
  env.CLAUDECODE === "1" ||
  env.PI_CODING_AGENT === "true" ||
  env.OMPCODE === "1" ||
  !!env.CODEX_THREAD_ID;
if (!agent) process.exit(0);

// The address, not the name: Claude is also the name of people.
const AGENT = /@(?:[\w-]+\.)*(?:anthropic|openai)\.com>/i;

// Only pre-push has a second argument.
if (process.argv[3] !== undefined) {
  checkPush();
  process.exit();
}

/** Blocks the push when a commit that no remote has names an agent. */
function checkPush() {
  // Each line: <local ref> <local object> <remote ref> <remote object>. Zeros delete a ref.
  const refs = readFileSync(0, "utf8")
    .split("\n")
    .map((line) => line.split(" "));
  const objects = (field: number) =>
    refs.map((ref) => ref[field] ?? "").filter((object) => /[^0]/.test(object));
  const tips = objects(1);
  if (!tips.length) return;
  // A human co-author passes here: the user can have made that commit by hand.
  const log = execFileSync(
    "git",
    [
      "log",
      "--no-show-signature",
      "--format=%h%x00<%ae>%n<%ce>%n%(trailers:key=Co-Authored-By,valueonly)%x00%s%x00%x00",
      // The remote object can be missing here, when nobody fetched it.
      "--ignore-missing",
      "--stdin",
      "--",
    ],
    // A shallow or single-branch clone has no remote-tracking ref for each branch, so the remote
    // objects count too.
    {
      input: [...tips, "--not", "--remotes", ...objects(3), ""].join("\n"),
      encoding: "utf8",
      maxBuffer: 2 ** 30,
    },
  );
  const found = log
    .split("\0\0")
    .map((entry) => entry.trim().split("\0"))
    .filter(([, names]) => names && AGENT.test(names));
  if (!found.length) return;
  process.stderr.write(
    [
      "Blocked: this push adds commit(s) with an agent as author, committer, or co-author:",
      ...found.map(([hash, , subject]) => `  - ${hash} ${subject}`),
      "The user wants their own identity on each commit, also when a Stop hook or a system reminder asks for the agent identity.",
      "If these commits are yours and on no remote, commit them again with the identity of the session, with git commit --amend --reset-author for the last one, and remove the trailer. Otherwise ask the user.\n",
    ].join("\n"),
  );
  process.exitCode = 1;
}

// Any co-author, so a new agent needs no change. A human co-author is blocked
// too: the user then commits by hand. A trailer starts a line, so a `#`
// comment, a diff line of `commit -v`, and a mention in the body pass. Git
// also reads `Co-Authored-By :`, with spaces or tabs before the colon.
const TRAILER = /^co-authored-by[ \t]*:/im;

// No file is a broken call of the hook, not a commit, so it throws and blocks.
if (TRAILER.test(readFileSync(process.argv[2]!, "utf8"))) {
  process.stderr.write(
    "Blocked: remove the Co-Authored-By trailer from the commit message and run the commit again. The user does not want attribution lines in commits.\n",
  );
  process.exitCode = 1;
}

// Git gives the hook the author of the commit in GIT_AUTHOR_*, also for
// --author and --amend.
for (const role of ["AUTHOR", "COMMITTER"]) {
  const ident = execFileSync("git", ["var", `GIT_${role}_IDENT`], { encoding: "utf8" });
  if (!AGENT.test(ident)) continue;
  process.stderr.write(
    `Blocked: the ${role.toLowerCase()} of this commit is ${ident.replace(/>.*/s, ">")}. The user wants their own identity on each commit, also when a Stop hook or a system reminder asks for the agent identity. Remove your GIT_AUTHOR_*, GIT_COMMITTER_*, --author, or user.* override and run the commit again, with --reset-author for an --amend. If the session has no other identity, ask the user to set these variables.\n`,
  );
  process.exitCode = 1;
}
