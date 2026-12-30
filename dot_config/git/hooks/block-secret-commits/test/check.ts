/**
 * End-to-end check for ../main.ts: builds throwaway repos and runs real
 * commits, with the hook command from dot_config/git/config set through
 * GIT_CONFIG_* variables. HOME is a temporary folder that links to this hook
 * folder, so the check runs this source and not the deployed copy. Checks
 * whether the commit blocks, and the message. Most cases need betterleaks
 * and are skipped without it. The cases without betterleaks always run,
 * because those must block with no tools.
 *
 * Run: node test/check.ts, from the hook directory.
 */

import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  truncateSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL("..", import.meta.url));
const repoRoot = resolve(here, "../../../..");
const tmp = mkdtempSync(join(tmpdir(), "block-secret-commits-test-"));
process.on("exit", () => rmSync(tmp, { recursive: true, force: true }));
mkdirSync(join(tmp, "home/.config/git/hooks"), { recursive: true });
symlinkSync(here, join(tmp, "home/.config/git/hooks/block-secret-commits"));

// Git parses the value, as it does for ~/.config/git/config: a `;` outside
// quotes starts a comment.
const command = spawnSync(
  "git",
  [
    "config",
    "--file",
    `${repoRoot}/dot_config/git/config`,
    "--get",
    "hook.block-secret-commits.command",
  ],
  { encoding: "utf8" },
).stdout.trim();
assert.ok(command, "no block-secret-commits command in dot_config/git/config");

const gitEnv = {
  ...process.env,
  HOME: join(tmp, "home"),
  GIT_AUTHOR_NAME: "test",
  GIT_AUTHOR_EMAIL: "test@example.com",
  GIT_COMMITTER_NAME: "test",
  GIT_COMMITTER_EMAIL: "test@example.com",
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_COUNT: "2",
  GIT_CONFIG_KEY_0: "hook.block-secret-commits.event",
  GIT_CONFIG_VALUE_0: "pre-commit",
  GIT_CONFIG_KEY_1: "hook.block-secret-commits.command",
  GIT_CONFIG_VALUE_1: command,
};
const haveBetterleaks = spawnSync("betterleaks", ["version"]).status === 0;

let failures = 0;
async function check(what: string, run: () => void | Promise<void>) {
  try {
    await run();
  } catch (error) {
    failures += 1;
    console.error(`FAIL ${what}\n  ${(error as Error).message}`);
  }
}

function git(repo: string, ...args: string[]) {
  const ran = spawnSync("git", ["-C", repo, ...args], { env: gitEnv });
  if (ran.status !== 0) throw new Error(`git ${args.join(" ")}: ${ran.stderr}`);
}

/** Writes each file, with its folders, under the repo. */
function write(repo: string, files: Record<string, string>) {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, name)), { recursive: true });
    writeFileSync(join(repo, name), text);
  }
}

/** A repo with one seed commit, then the files staged. */
function mkrepo(name: string, files: Record<string, string> = {}) {
  const repo = join(tmp, name);
  mkdirSync(repo);
  git(repo, "init", "-q", ".");
  write(repo, { "seed.txt": "seed\n" });
  git(repo, "add", "-A");
  git(repo, "commit", "-qm", "seed");
  write(repo, files);
  git(repo, "add", "-A", "-f");
  return repo;
}

/** A folder for PATH that holds the given programs, as links or scripts. */
function bin(name: string, programs: Record<string, string>) {
  const folder = join(tmp, name);
  mkdirSync(folder);
  for (const [program, target] of Object.entries(programs)) {
    const path = join(folder, program);
    if (target.startsWith("#!")) {
      writeFileSync(path, target);
      chmodSync(path, 0o755);
    } else symlinkSync(target, path);
  }
  return folder;
}
const gitPath = spawnSync("/bin/sh", ["-c", "command -v git"], { encoding: "utf8" }).stdout.trim();
// PATH values: node and no betterleaks; no node; a node that fails. Each has
// this git, which supports config-based hooks.
const noBetterleaks = `${bin("node-only", { node: process.execPath, git: gitPath })}:/usr/bin:/bin`;
const noNode = bin("no-node", { git: gitPath });
const oldNode = bin("old-node", { git: gitPath, node: "#!/bin/sh\nexit 1\n" });

/** Runs `git commit` with the args in the repo, as an agent or you would. */
const commit = (repo: string, args = ["-m", "x"], env: Record<string, string> = {}) =>
  spawnSync("git", ["-C", repo, "commit", "-q", ...args], {
    env: { ...gitEnv, ...env },
    encoding: "utf8",
  });

const blocks = (repo: string, args?: string[], env?: Record<string, string>) =>
  assert.notEqual(commit(repo, args, env).status, 0, "the commit was not blocked");
const allows = (repo: string, args?: string[], env?: Record<string, string>) => {
  const ran = commit(repo, args, env);
  assert.equal(ran.status, 0, ran.stderr);
};

// A NUL byte makes git report a blob as binary, which is the same test
// betterleaks uses to skip it in a patch. The token is a random string
// shaped like a GitHub PAT. It matches no live account.
const TOKEN = "ghp_9f3Kd82jSlqQm4Zx7VbNc1Rt6Yu0Ii5Oo3Pp"; // betterleaks:allow
const secret = `token = "${TOKEN}"\n`;
const secretBin = `BIN\0\0${secret.trimEnd()}\0\0\n`;
const plainBin = "PK\x03\x04\0\0plain\0payload\n";

// --- Cases without betterleaks ---

// Without betterleaks the scan cannot judge, so it blocks every added binary.
await check("binary blocked when betterleaks is unavailable", () =>
  blocks(mkrepo("binnobl", { "archive.dat": plainBin }), undefined, { PATH: noBetterleaks }),
);

// The hook command blocks a commit when main.ts cannot give a verdict.
await check("blocks a commit when node is missing, and names the problem", () => {
  const ran = commit(mkrepo("nonode"), ["--allow-empty", "-m", "x"], { PATH: noNode });
  assert.notEqual(ran.status, 0);
  assert.match(ran.stderr, /needs node 23\.6 or later/);
});
await check("blocks a commit when node fails", () =>
  blocks(mkrepo("oldnode"), ["--allow-empty", "-m", "x"], { PATH: oldNode }),
);

// A failed index read must not be treated as an empty binary list.
await check("an error in the binary scan blocks", () => {
  const repo = mkrepo("broken-diff");
  const brokenGit = bin("broken-git", {
    git: `#!/bin/sh\nif [ "$1" = diff ]; then exit 1; fi\nexec "${gitPath}" "$@"\n`,
  });
  const ran = commit(repo, ["--allow-empty", "-m", "x"], {
    GIT_EXEC_PATH: brokenGit,
  });
  assert.notEqual(ran.status, 0);
  assert.match(ran.stderr, /binary scan of this commit failed/);
});

// The list is larger than one pipe read, so a read ends inside a character.
await check("allowlisted binaries with multibyte names in a long list allowed", () => {
  const names = Array.from({ length: 700 }, (_, i) => `${"日本語".repeat(20)}${i}.dat`);
  const repo = mkrepo("multibyte", Object.fromEntries(names.map((name) => [name, plainBin])));
  write(repo, { ".agent-allow-secrets": `${names.join("\n")}\n` });
  allows(repo);
});

if (haveBetterleaks) {
  await check("ordinary binary and image allowed", () =>
    allows(
      mkrepo("binplain", {
        "archive.dat": plainBin,
        "pic.gif": "GIF89a\0\0\x01\0\x01\0\x80",
      }),
    ),
  );

  // An innocuous name with a secret inside: only the content of the binary
  // can catch it.
  await check("binary holding a secret blocked, and named", () => {
    const ran = commit(mkrepo("binsecret", { "payload.dat": secretBin }));
    assert.notEqual(ran.status, 0);
    assert.match(ran.stderr, /payload\.dat/);
  });

  // The default config exempts these extensions from every rule, so they
  // block only because the hook scans a copy with a neutral name.
  for (const name of ["logo.png", "notes.pdf"])
    await check(`secret inside ${name} blocked`, () => blocks(mkrepo(name, { [name]: secretBin })));

  // Spaces, quotes, newlines, and revision-like names must survive parsing.
  for (const [i, name] of ['we ird".dat', "line\nbreak.dat", ":blob.dat"].entries())
    await check(`binary with unusual name ${JSON.stringify(name)} blocked`, () => {
      const repo = mkrepo(`binodd-${i}`, { [name]: secretBin });
      const ran = commit(repo);
      assert.notEqual(ran.status, 0);
      assert.ok(ran.stderr.includes(name));
    });

  // `:0:a.dat` means stage 0 of a.dat, not the file "0:a.dat".
  await check("binary with a stage-like name is not read as another file", () => {
    const ran = commit(mkrepo("binstage", { "a.dat": plainBin, "0:a.dat": secretBin }));
    assert.notEqual(ran.status, 0);
    assert.match(ran.stderr, /0:a\.dat/);
  });

  await check("staged binary secret blocks after a clean worktree replacement", () => {
    const repo = mkrepo("bin-staged-secret", { "payload.dat": secretBin });
    write(repo, { "payload.dat": plainBin });
    blocks(repo);
  });
  await check("clean staged binary allows despite a worktree secret", () => {
    const repo = mkrepo("bin-staged-clean", { "payload.dat": plainBin });
    write(repo, { "payload.dat": secretBin });
    allows(repo);
  });
  for (const [name, content, shouldBlock] of [
    ["removed-secret", secretBin, true],
    ["removed-clean", plainBin, false],
  ] as const)
    await check(`staged binary is scanned after worktree removal: ${name}`, () => {
      const repo = mkrepo(name, { "payload.dat": content });
      rmSync(join(repo, "payload.dat"));
      if (shouldBlock) blocks(repo);
      else allows(repo);
    });

  await check("staged secret blocks after replacement with a worktree symlink", () => {
    const repo = mkrepo("bin-symlink", { "payload.dat": secretBin });
    rmSync(join(repo, "payload.dat"));
    symlinkSync("seed.txt", join(repo, "payload.dat"));
    blocks(repo);
  });

  await check("binary scan uses the temporary index of a path-only commit", () => {
    const repo = mkrepo("bin-only", { "payload.dat": secretBin, "clean.txt": "clean\n" });
    allows(repo, ["--only", "-m", "clean only", "clean.txt"]);
    blocks(repo);
  });

  await check("binary secret blocks on the first commit", () => {
    const repo = join(tmp, "bin-initial");
    mkdirSync(repo);
    git(repo, "init", "-q", ".");
    write(repo, { "payload.dat": secretBin });
    git(repo, "add", "-A");
    blocks(repo);
  });

  await check("binary export failure blocks", () => {
    const repo = mkrepo("bin-export-error", { "payload.dat": plainBin });
    const brokenGit = bin("broken-export", {
      git: `#!/bin/sh\nif [ "$1" = cat-file ] && [ "$2" = blob ]; then exit 1; fi\nexec "${gitPath}" "$@"\n`,
    });
    blocks(repo, undefined, { GIT_EXEC_PATH: brokenGit });
  });

  await check("binary above 100 MiB blocks unless allowlisted", () => {
    const repo = mkrepo("bin-large", { "large.png": plainBin });
    truncateSync(join(repo, "large.png"), 100 * 1024 * 1024 + 1);
    git(repo, "add", "large.png");
    const ran = commit(repo);
    assert.notEqual(ran.status, 0);
    assert.match(ran.stderr, /100 MiB/);
    allows(repo, undefined, { AGENT_ALLOW_SECRETS: "large.png" });
  });

  // --diff-filter=A covers added files only.
  await check("modified tracked binary allowed", () => {
    const repo = mkrepo("binmod", { "logo.dat": plainBin });
    git(repo, "commit", "-qm", "addbin");
    write(repo, { "logo.dat": secretBin });
    git(repo, "add", "-A");
    allows(repo);
  });

  await check("binary exempted by .agent-allow-secrets", () =>
    allows(
      mkrepo("binallow", {
        "payload.dat": secretBin,
        ".agent-allow-secrets": "payload.dat\n",
      }),
    ),
  );

  // --- Name rule ---

  const names = [
    ".env",
    ".env.local",
    ".env.schema.local",
    ".envrc",
    ".netrc",
    ".pgpass",
    ".htpasswd",
    ".git-credentials",
    ".dockercfg",
    "prod.env",
    "production.env",
    "local.env",
    "config/prod.env",
    ".s3cfg",
    ".gitrobrc",
    ".bash_history",
    ".zsh_history",
    "credentials.json",
    "id_rsa",
    "id_dsa",
    "id_ecdsa",
    "id_ed25519",
    "server.pem",
    "private.key",
    "deploy.keypair",
    "key.p8",
    "key.pkcs8",
    "putty.ppk",
    "cert.pfx",
    "bundle.p12",
    "bundle.pkcs12",
    "store.keystore",
    "my.keyring",
    "app.jks",
    "vault.kdb",
    "login.keychain",
    "vpn.ovpn",
    "cluster.kubeconfig",
    "conn.tblk/config.ovpn",
    "pw.agilekeychain/data.json",
  ];
  const placeholders = (list: string[]) =>
    Object.fromEntries(list.map((name) => [name, "placeholder\n"]));

  // Every secret name, staged together, must be named in one block.
  const named = commit(mkrepo("names", placeholders(names)));
  await check("secret file names blocked", () => assert.notEqual(named.status, 0));
  await check("every secret name appears in the block message", () =>
    assert.deepEqual(
      names.filter((name) => !named.stderr.includes(name)),
      [],
    ),
  );

  // Default betterleaks has no secret-filename rule, so without the config it finds nothing.
  await check("the inspect command of the message shows a name finding", () => {
    const repo = mkrepo("inspect", placeholders([".envrc"]));
    const inspect = /^Inspect with: (.*)$/m.exec(commit(repo).stderr)?.[1] ?? "";
    const ran = spawnSync("/bin/sh", ["-c", inspect], { cwd: repo, env: gitEnv, encoding: "utf8" });
    assert.match(ran.stdout + ran.stderr, /secret-filename/);
  });
  await check("the message tells that a comment does not clear a name finding", () => {
    const ran = commit(mkrepo("name-comment", { ".envrc": "example # betterleaks:allow\n" }));
    assert.notEqual(ran.status, 0);
    assert.match(ran.stderr, /no effect on a file name finding/);
  });

  // A real keystore is binary, so only the binary scan sees its name.
  const namedBinary = commit(
    mkrepo("names-binary", Object.fromEntries(names.map((name) => [name, plainBin]))),
  );
  await check("every secret name with binary content is blocked and named", () =>
    assert.deepEqual(
      names.filter((name) => !namedBinary.stderr.includes(`  - ${name}\n`)),
      [],
    ),
  );
  // The name rules see the path as the content scan does, relative to the repo root.
  await check("anchored path rule of a repo config blocks a binary", () => {
    const ran = commit(
      mkrepo("anchored-rule", {
        ".betterleaks.toml":
          '[[rules]]\nid = "store-name"\ndescription = "x"\npath = "^store[.]jks$"\n',
        "store.jks": plainBin,
      }),
    );
    assert.notEqual(ran.status, 0);
    assert.match(ran.stderr, / {2}- store\.jks\n/);
  });
  await check("anchored path allowlist of a repo config clears a binary name", () =>
    allows(
      mkrepo("anchored-allowlist", {
        ".betterleaks.toml": `prefilter = 'attributes["path"] == "store.jks"'\n[extend]\npath = "${here}conf/betterleaks.toml"\n`,
        "store.jks": plainBin,
      }),
    ),
  );
  await check(
    "value fingerprint in .betterleaksignore clears the content of a binary, not its name",
    () => {
      const ignore = `${createHash("sha256").update(TOKEN).digest("hex")}\n`;
      allows(mkrepo("ignore-content", { ".betterleaksignore": ignore, "a.dat": secretBin }));
      blocks(mkrepo("ignore-name", { ".betterleaksignore": ignore, "store.jks": secretBin }));
    },
  );
  // A global "*.jks binary" would hide the text that stands for the name from the diff.
  await check("secret name with a global binary attribute blocked", () => {
    const xdg = join(tmp, "xdg");
    write(xdg, { "git/attributes": "*.jks binary\n" });
    blocks(mkrepo("binary-attribute", { "a.jks": plainBin }), undefined, { XDG_CONFIG_HOME: xdg });
  });
  // Such a path fits the limit of macOS in the repo, but not below a temporary folder.
  await check("binary with a path near the path length limit", () => {
    const folder = Array(5).fill("d".repeat(190)).join("/");
    for (const [name, content, shouldBlock] of [
      ["clean.dat", plainBin, false],
      ["secret.dat", secretBin, true],
      ["store.jks", plainBin, true],
    ] as const) {
      const repo = mkrepo(`long-${name}`);
      const env = { env: gitEnv, encoding: "utf8" } as const;
      const args = ["-C", repo, "hash-object", "-w", "--stdin"];
      const sha = spawnSync("git", args, { ...env, input: content }).stdout.trim();
      git(repo, "update-index", "--add", "--cacheinfo", `100644,${sha},${folder}/${name}`);
      if (shouldBlock) blocks(repo);
      else allows(repo);
    }
  });
  await check("template and public key names with binary content allowed", () =>
    allows(mkrepo("allowed-binary", { ".env.example": plainBin, "id_rsa.pub": plainBin })),
  );

  await check("templates and ordinary files allowed", () =>
    allows(
      mkrepo(
        "allowed",
        placeholders([
          ".env.example",
          ".env.sample",
          ".env.template",
          ".env.dist",
          "example.env",
          "sample.env",
          "template.env",
          "dist.env",
          "prod.env.example",
          ".env.schema",
          "app/.env.schema",
          "main.go",
          "README.md",
          "config.yaml",
          "id_rsa.pub",
          "server.crt",
          "notes.gpg",
        ]),
      ),
    ),
  );
  // The name of a schema is exempt, and its content is not.
  await check("a secret in .env.schema blocked by a content rule", () => {
    const ran = commit(mkrepo("schema-secret", { ".env.schema": `TOKEN=${TOKEN}\n` }));
    assert.notEqual(ran.status, 0);
    assert.match(ran.stderr, /github-pat in \.env\.schema:1/);
    assert.doesNotMatch(ran.stderr, /secret-filename/);
  });
  // A repo with its own config keeps it, so the name rule stops applying.
  // betterleaks loads neither file by itself; the hook passes it with --config.
  for (const name of [".betterleaks.toml", ".gitleaks.toml"]) {
    await check(`repo ${name} wins over the shipped config`, () =>
      allows(
        mkrepo(`ownconfig${name}`, {
          [name]: "[extend]\nuseDefault = true\n",
          ".env": "placeholder\n",
        }),
      ),
    );
  }

  // --- Content scan ---

  await check("block  staged secret", () => blocks(mkrepo("leak", { "app.py": secret })));
  await check("allow  clean staged content", () =>
    allows(mkrepo("clean", { "app.py": 'def main():\n    print("hello")\n' })),
  );
  await check("allow  empty commit", () => allows(mkrepo("empty"), ["--allow-empty", "-m", "x"]));
  await check("allow  unstaged secret", () => {
    const repo = mkrepo("unstaged", { "app.py": "x = 1\n" });
    write(repo, { "app.py": secret });
    allows(repo);
  });

  // The message must name the finding.
  const message = commit(mkrepo("message", { "app.py": secret }));
  await check("msg    names rule, file and line", () =>
    assert.match(message.stderr, /github-pat in app\.py:1/),
  );
  await check("msg    gives the .betterleaksignore entry", () =>
    assert.match(message.stderr, /fingerprint: [0-9a-f]{64}\)/),
  );
  await check("msg    keeps the secret value out", () =>
    assert.doesNotMatch(message.stderr, new RegExp(TOKEN)),
  );
  await check("the .betterleaksignore entry of the message clears the value", () => {
    const repo = mkrepo("fingerprint", { "app.py": secret });
    const entry = /fingerprint: ([^)]+)\)/.exec(commit(repo).stderr)?.[1];
    write(repo, { ".betterleaksignore": `${entry}\n` });
    allows(repo);
  });
  // betterleaks 1 used this form. betterleaks 2 skips the line.
  await check("a location fingerprint of betterleaks 1 clears nothing", () =>
    blocks(
      mkrepo("old-fingerprint", {
        "app.py": secret,
        ".betterleaksignore": "app.py:github-pat:1\n",
      }),
    ),
  );
  await check("msg    marks a name finding, which has no fingerprint", () =>
    assert.match(
      commit(mkrepo("name-finding", { "prod.env": "placeholder\n" })).stderr,
      /secret-filename in prod\.env \(file name\)/,
    ),
  );
  // These settings change the patch that the scan reads.
  await check("git config that changes the diff does not hide a secret", () => {
    const repo = mkrepo("diff-config", { "app.py": secret });
    git(repo, "config", "diff.noprefix", "true");
    git(repo, "config", "color.ui", "always");
    git(repo, "config", "diff.external", "true");
    const ran = commit(repo);
    assert.notEqual(ran.status, 0);
    assert.match(ran.stderr, /github-pat in app\.py:1/);
  });
  // An agent runs these commands as they are, so a folder name must not reach the shell as code.
  await check("msg    gives commands that take the repo path literally", () => {
    const repo = mkrepo("acme-$v1$(touch pwned)'s", {
      ".betterleaks.toml": '[[rules]]\nid = "store-name"\ndescription = "x"\npath = "^a[.]txt$"\n',
      "a.txt": "x\n",
    });
    const { stderr } = commit(repo);
    const sh = (pattern: RegExp) => {
      const script = pattern.exec(stderr)?.[1] ?? "";
      const ran = spawnSync("/bin/sh", ["-c", script], {
        cwd: repo,
        env: gitEnv,
        encoding: "utf8",
      });
      return ran.stdout + ran.stderr;
    };
    assert.match(sh(/^Inspect with: (.*)$/m), /store-name/);
    assert.equal(sh(/keep it out of git: (.*)$/m), "");
    assert.match(readFileSync(join(repo, ".git/info/exclude"), "utf8"), /^\.agent-allow-\*$/m);
    assert.ok(!existsSync(join(repo, "pwned")), "the folder name ran as a command");
  });
  // The portable fix must be offered, and the local list marked as the last
  // resort. The fingerprint above comes from the finding line, not from the
  // list of fixes.
  await check("msg    offers the portable ignore file", () =>
    assert.match(message.stderr, /\* add the fingerprint above to .*\.betterleaksignore/),
  );
  await check("msg    marks .agent-allow-secrets as the fallback", () => {
    assert.match(message.stderr, /last resort/);
    assert.match(message.stderr, /--git-path info\/exclude/);
  });

  // --- A commit that stages for itself: git gives the hook that index ---

  const dirty = mkrepo("dash-a", { "app.py": 'token = "placeholder"\n' });
  git(dirty, "commit", "-qm", "add app");
  write(dirty, { "app.py": secret });
  for (const args of [
    ["-am", "wip"],
    ["--all", "-m", "wip"],
    ["-m", "wip", "app.py"],
  ])
    await check(`block  git commit ${args.join(" ")} on a tracked edit`, () => blocks(dirty, args));
  // Without -a or the path, the change is not part of the commit.
  await check("allow  git commit --allow-empty -m wip", () =>
    allows(dirty, ["--allow-empty", "-m", "wip"]),
  );

  // --- Slow scans and signals ---

  // A shim for one betterleaks command; the others run the real program.
  const real = spawnSync("/bin/sh", ["-c", "command -v betterleaks"], {
    encoding: "utf8",
  }).stdout.trim();
  const shim = (name: string, subcommand: string, script: string) =>
    `${bin(name, {
      node: process.execPath,
      git: gitPath,
      betterleaks: `#!/bin/sh\n[ "$1" = ${subcommand} ] || exec "${real}" "$@"\n${script}\n`,
    })}:/usr/bin:/bin`;

  // This program catches SIGTERM and exits 1, so no signal reaches the hook.
  await check("warns when the content scan reaches the cap", () => {
    const ran = commit(mkrepo("cap", { "app.py": secret }), undefined, {
      PATH: shim(
        "slow-stdin",
        "stdin",
        "trap 'kill $!; exit 1' TERM\nsleep 30 >/dev/null 2>&1 &\nwait $!",
      ),
    });
    assert.equal(ran.status, 0, ran.stderr);
    assert.match(ran.stderr, /Warning: betterleaks hit the 4s scan cap/);
  });
  // betterleaks 1 has no --git-diff and fails so.
  await check("warns when the content scan fails", () => {
    const ran = commit(mkrepo("scan-error", { "app.py": secret }), undefined, {
      PATH: shim("failing-stdin", "stdin", "exit 126"),
    });
    assert.equal(ran.status, 0, ran.stderr);
    assert.match(ran.stderr, /Warning: betterleaks failed, so this commit was NOT scanned/);
  });
  await check("warns when git gives no patch for the content scan", () => {
    const noPatch = bin("no-patch", {
      git: `#!/bin/sh\ncase "$*" in *--no-ext-diff*) exit 1;; esac\nexec "${gitPath}" "$@"\n`,
    });
    const ran = commit(mkrepo("no-patch-repo", { "app.py": secret }), undefined, {
      GIT_EXEC_PATH: noPatch,
    });
    assert.match(ran.stderr, /NOT scanned/);
  });
  await check("a hanging config query is capped, and the shipped rules still apply", () => {
    const start = Date.now();
    blocks(mkrepo("config-hang", { "prod.env": "placeholder\n" }), undefined, {
      PATH: shim("slow-config", "config", "exec sleep 30"),
    });
    assert.ok(Date.now() - start < 25_000, "the commit waited for betterleaks config path");
  });
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const)
    await check(`${signal} during the binary scan removes the blob copies`, async () => {
      const repo = mkrepo(`kill-${signal}`, { "payload.dat": secretBin });
      const folder = join(tmp, `tmpdir-${signal}`);
      mkdirSync(folder);
      const marker = join(tmp, `scanning-${signal}`);
      const child = spawn("git", ["-C", repo, "commit", "-qm", "x"], {
        env: {
          ...gitEnv,
          TMPDIR: folder,
          PATH: shim(`slow-fs-${signal}`, "fs", `: >"${marker}"\nexec sleep 30`),
        },
        detached: true, // Its own process group, as a commit in a terminal has.
        stdio: "ignore",
      });
      for (let i = 0; i < 200 && !existsSync(marker); i += 1) await sleep(100);
      assert.equal(readdirSync(folder).length, 1, "the binary scan did not start");
      process.kill(-child.pid!, signal);
      for (let i = 0; i < 50 && readdirSync(folder).length; i += 1) await sleep(100);
      assert.deepEqual(readdirSync(folder), []);
    });

  // --- The allowlist covers the content scan ---

  await check("allow  allowlisted by path", () =>
    allows(
      mkrepo("allowed-path", {
        "config/prod.env": secret,
        ".agent-allow-secrets": "config/prod.env\n",
      }),
    ),
  );
  await check("allow  allowlisted by basename", () =>
    allows(
      mkrepo("allowed-base", {
        "config/prod.env": secret,
        ".agent-allow-secrets": "# comment\n\nprod.env\n",
      }),
    ),
  );
  await check("allow  allowlisted by AGENT_ALLOW_SECRETS", () =>
    allows(mkrepo("allowed-env", { "app.py": secret }), undefined, {
      AGENT_ALLOW_SECRETS: "other.txt:app.py",
    }),
  );
  await check("block  second file not allowlisted", () =>
    blocks(
      mkrepo("allowed-partial", {
        "config/prod.env": secret,
        "app.py": secret,
        ".agent-allow-secrets": "config/prod.env\n",
      }),
    ),
  );
} else console.log("skip: betterleaks missing, so only the cases without it ran");

if (failures) {
  console.error(`${failures} failed`);
  process.exitCode = 1;
} else console.log("all pass");
