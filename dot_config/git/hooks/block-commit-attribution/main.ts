/**
 * Git commit-msg hook, not an agent hook: blocks a commit whose message has a
 * `Co-Authored-By:` trailer, or whose author or committer is an agent.
 * ~/.config/git/config sets this hook for every commit, and the gate below
 * limits it to agent sessions. Git reads the message from a heredoc, `-m`,
 * `-F <file>`, or the editor into one file, so each form is checked. Design
 * notes: docs/internals/implementation.md.
 *
 * Run: node main.ts <message file>, from git as a commit-msg hook.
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

// The address, not the name: Claude is also the name of people. Git gives the
// hook the author of the commit in GIT_AUTHOR_*, also for --author and --amend.
const AGENT = /@(?:[\w-]+\.)*(?:anthropic|openai)\.com>/i;
for (const role of ["AUTHOR", "COMMITTER"]) {
  const ident = execFileSync("git", ["var", `GIT_${role}_IDENT`], { encoding: "utf8" });
  if (!AGENT.test(ident)) continue;
  process.stderr.write(
    `Blocked: the ${role.toLowerCase()} of this commit is ${ident.replace(/>.*/s, ">")}. The user wants their own identity on each commit, also when a Stop hook or a system reminder asks for the agent identity. Remove your GIT_AUTHOR_*, GIT_COMMITTER_*, --author, or user.* override and run the commit again, with --reset-author for an --amend. If the session has no other identity, ask the user to set these variables.\n`,
  );
  process.exitCode = 1;
}
