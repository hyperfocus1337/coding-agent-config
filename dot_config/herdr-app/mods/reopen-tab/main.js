// Reopen Closed Tab, as in a browser: cmd-shift-t opens the last closed tab again, in its space and
// at its place, with the folder and the running command of its first pane. A kept, frameless
// window copy (props.tracker) records each tab; a copy opened with mod.open only starts that window
// and closes itself.
import { View, div } from "gpui-kit";
import {
  spaces,
  panes,
  terminals,
  machines,
  run,
  props,
  openOverlay,
  closeOverlay,
  nextCommand,
  checking,
  readTextFile,
  home,
  exec,
  window,
} from "herdr";

const KEEP = 20;
const TRACK_MS = 2000;
// How often a process group is read again: /clear moves a running Claude to a new session ID.
const PROBE_MS = 10000;
const LAUNCHER = "command $argv[2..]; exec $argv[1] -li";
const SHELLS = new Set(["fish", "zsh", "bash", "sh", "nu"]);
// The host command that gets back into a cas or cbx agent session, which exec.sh of
// coding-agent-sandbox keeps on the terminal while the agent runs in the container, or in the
// sandbox of Docker Sandboxes.
const RESUME_LABEL = "coding-agent-sandbox.resume";

// Claude's flags that pick a session, and whether each takes a value. A value is dropped only
// when the next word is no flag, as Claude parses its optional --resume value.
// shortcut: the --flag=value form is not dropped; add it if a reopened Claude gets two sessions.
const SESSION_FLAGS = {
  "--resume": 1,
  "-r": 1,
  "--continue": 0,
  "-c": 0,
  "--session-id": 1,
  "--fork-session": 0,
};

// Claude's flags whose value can have a space, so a last word after one is no task.
const TEXT_FLAGS = new Set([
  "--append-system-prompt",
  "--system-prompt",
  "--settings",
  "--agents",
  "--mcp-config",
]);

// A Claude argv without the task it started with, which is its last word. A reopened tab resumes
// the session, and the task would run in it a second time.
// shortcut: a task is told from a flag value by its space; a task of one word runs again. Read the
// task from Herdr if tab.new ever records it.
function withoutTask(argv) {
  const last = argv.at(-1) ?? "";
  const task = argv.length > 1 && /\s/.test(last) && !TEXT_FLAGS.has(argv.at(-2));
  return task ? argv.slice(0, -1) : argv;
}

// The fish command that gets back into the session of a Claude that ran as argv.
function claudeResume(argv, session) {
  const resume = session ? ["--resume", session] : ["--continue"];
  const words = ["command", ...withoutFlags(withoutTask(argv), SESSION_FLAGS), ...resume];
  return ["fish", "-C", words.map(fishQuote).join(" ")];
}

function withoutFlags(argv, flags) {
  const out = [];
  for (let i = 0; i < argv.length; i++) {
    const takes = flags[argv[i]];
    if (takes === undefined) out.push(argv[i]);
    else if (takes && argv[i + 1] && !argv[i + 1].startsWith("-")) i++;
  }
  return out;
}

// Prints the session file of the Claude with pid $1 on another machine, or nothing.
const REMOTE_SESSION = 'cat "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/sessions/$1.json" 2>/dev/null';

// The key of a process group in the probe cache: process group IDs repeat between machines.
function groupKey(machine, pgid) {
  return (machine ?? "") + ":" + pgid;
}

// The machine of a terminal address (vps/t7), or null for this computer (t7).
function machineOf(address) {
  return address.includes("/") ? address.split("/")[0] : null;
}

// The {pid, comm} lines of `ps -o pid=,comm=` or `pgrep -l`, comm without its folder.
function parseGroup(stdout) {
  return stdout
    .split("\n")
    .map((line) => line.trim().match(/^(\d+)\s+(.*)$/))
    .filter(Boolean)
    .map(([, pid, comm]) => ({ pid: Number(pid), comm: comm.split("/").pop() }));
}

// One fish word that stands for s.
function fishQuote(s) {
  return /^[\w@%+=:,./-]+$/.test(s) ? s : "'" + s.replace(/[\\']/g, "\\$&") + "'";
}

// The argv of tab.new for what ran in a closed tab (run: {argv, agent, session}). Claude resumes
// its session by ID, with its own flags (`command` skips the fish function, which adds flags).
// Pi sets its process title over its argv, so only `pi --continue` is left: the newest session of
// the folder. Any other program goes on the fish prompt and does not run until Enter, so a git
// push or an rm does not run twice. Nothing running (run is null): the default shell.
// shortcut: pi has no session file per process, so --continue takes another session when two pi
// ran in one folder; read pi's session the way coding-agent-sandbox exec.sh does under cmux.
// Each run has one of three shapes: {resume} (a cas or cbx label), {argv, launched, session} (a
// keys.json argv) or {argv, agent, session} (a typed command).
function reopenArgv(run) {
  if (!run) return undefined;
  if (run.resume) return ["fish", "-C", run.resume];
  // A program started with the tab (a keys.json argv) starts again the same way, at once. A
  // Claude resumes its session, without the task it started with.
  if (run.launched) {
    const [sh, flag, cmd] = run.argv;
    if (sh === "claude") return claudeResume(run.argv, run.session);
    const claude = sh === "fish" && flag === "-C" && /^claude(\s|$)/.test(cmd ?? "");
    return claude && run.session ? ["fish", "-C", `${cmd} --resume ${run.session}`] : run.argv;
  }
  const { argv, agent, session } = run;
  // fish -C, as keys.json starts agents: the tab stays open in fish when the program ends.
  // shortcut: fish must be on the space's machine; use the machine's shell if a remote has none.
  if (agent === "claude") return claudeResume(argv, session);
  if (agent === "pi") return ["fish", "-C", "pi --continue"];
  return ["fish", "-C", "commandline -r -- " + fishQuote(argv.map(fishQuote).join(" "))];
}

// The tabs of open (id -> tab) that are not in now, except tabs whose machine is not ready: an
// offline or loading machine hides its tabs without closing them.
function closedTabs(open, now, ready) {
  return [...open].filter(([id, t]) => !now.has(id) && ready.has(t.machine)).map(([, t]) => t);
}

// The closed tabs whose terminal shows in no pane. A tab also goes when its only pane moves into
// another tab (the pane-to-tab mod): that program runs on, so the tab did not close.
function notMoved(closed, ps) {
  return closed.filter((t) => !ps.some((p) => p.terminal === t.terminal));
}

// Self-check of the closed-tab rules, run by herdr-app check.
function selfCheck() {
  const ok = (cond, what) => {
    if (!cond) throw new Error("reopen-tab self-check: " + what);
  };
  const a = { machine: null, folder: "/a" };
  const b = { machine: "vps", folder: "/b" };
  const open = new Map([
    ["a", a],
    ["b", b],
  ]);
  const gone = closedTabs(open, new Map([["b", b]]), new Set([null]));
  ok(gone.length === 1 && gone[0] === a, "a closed tab");
  ok(
    closedTabs(open, new Map([["a", a]]), new Set([null])).length === 0,
    "skips a machine not ready",
  );
  ok(closedTabs(open, new Map(open), new Set([null, "vps"])).length === 0, "nothing closed");
  const went = [{ terminal: "t1" }, { terminal: "t2" }];
  const left = notMoved(went, [{ terminal: "t2" }, { terminal: null }]);
  ok(left.length === 1 && left[0] === went[0], "a tab whose pane moved did not close");
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  ok(
    fishQuote("it's a\\b") === "'it\\'s a\\\\b'" && fishQuote("src/a.js") === "src/a.js",
    "fish quoting",
  );
  ok(same(reopenArgv(null), undefined), "nothing running");
  ok(
    same(reopenArgv({ resume: "cas resume claude s p" }), ["fish", "-C", "cas resume claude s p"]),
    "a cas agent resumes",
  );
  ok(
    same(reopenArgv({ argv: ["nvim", "my file"] }), [
      "fish",
      "-C",
      "commandline -r -- 'nvim \\'my file\\''",
    ]),
    "a program goes on the prompt",
  );
  ok(
    same(
      reopenArgv({
        argv: ["claude", "--resume", "old", "--permission-mode", "auto"],
        agent: "claude",
        session: "new",
      }),
      ["fish", "-C", "command claude --permission-mode auto --resume new"],
    ),
    "claude resumes its session",
  );
  ok(
    same(reopenArgv({ argv: ["claude", "-c"], agent: "claude" }), [
      "fish",
      "-C",
      "command claude --continue",
    ]),
    "claude without a session ID",
  );
  ok(same(reopenArgv({ argv: ["pi", ""], agent: "pi" })[2], "pi --continue"), "pi continues");
  ok(
    same(
      reopenArgv({ argv: ["claude", "--model", "haiku", "fix the test"], agent: "claude" })[2],
      "command claude --model haiku --continue",
    ),
    "claude does not get its task again",
  );
  ok(
    same(withoutTask(["claude", "--append-system-prompt", "be short"]).length, 3) &&
      same(withoutTask(["claude", "--model", "haiku"]).length, 3),
    "a flag value is no task",
  );
  ok(
    same(
      reopenArgv({ argv: ["claude", "fix the test"], launched: true, session: "s" })[2],
      "command claude --resume s",
    ),
    "a claude started with the tab resumes",
  );
  const key = ["fish", "-C", "claude --permission-mode auto"];
  ok(
    same(reopenArgv({ argv: key, launched: true, session: "s" })[2], key[2] + " --resume s"),
    "a key-started claude resumes",
  );
  ok(
    same(
      reopenArgv({ argv: ["fish", "-C", "cas claude ."], launched: true, session: "s" })[2],
      "cas claude .",
    ),
    "other key commands start again",
  );
  // running() with a fixed probe: {comms, session} of the process group.
  const runs = (term, group) =>
    ReopenTab.prototype.running.call({ probe: () => group }, term, null);
  ok(
    same(
      ReopenTab.prototype.running.call(
        { probe: (pgid, machine) => ({ session: machine + pgid }) },
        { pid: 1, program: { key: "claude" }, foreground: { pid: 7, argv: ["claude"] } },
        "vps",
      ),
      { argv: ["claude"], agent: "claude", session: "vps7" },
    ),
    "a claude on a machine is probed there",
  );
  const shell = { pid: 1, program: { shell: "fish" } };
  const fg = (argv, pid = 2) => ({ ...shell, foreground: { pid, argv } });
  ok(runs({ ...shell, foreground: null }) === undefined, "a finished terminal is not known");
  ok(runs(fg(["fish"], 1)) === null, "an idle shell");
  ok(same(runs(fg(["nvim", "a"])), { argv: ["nvim", "a"] }), "a typed program");
  const cas = { ...fg(["just"]), labels: { [RESUME_LABEL]: "cas resume claude s p" } };
  ok(same(runs(cas), { resume: "cas resume claude s p" }), "a cas label");
  ok(
    same(runs({ ...cas, labels: { [RESUME_LABEL]: "cbx resume pi s /p" } }), {
      resume: "cbx resume pi s /p",
    }),
    "a cbx label",
  );
  ok(
    same(runs({ ...cas, labels: { [RESUME_LABEL]: "rm -rf ~" } }), { argv: ["just"] }),
    "a label that is no cas or cbx resume command is ignored",
  );
  const keyed = fg(["fish", "-lic", LAUNCHER, "fish", "fish", "-C", "doom"], 1);
  ok(runs(keyed, { comms: ["fish", "fish"] }) === null, "a key-started program that ended");
  ok(
    same(runs(keyed, { comms: ["fish", "emacsclient"], session: undefined }), {
      argv: ["fish", "-C", "doom"],
      launched: true,
    }),
    "a key-started program that runs",
  );
  ok(
    same(parseGroup(" 12 /opt/homebrew/bin/fish\n345 claude\n"), [
      { pid: 12, comm: "fish" },
      { pid: 345, comm: "claude" },
    ]),
    "ps lines",
  );
}

export default class ReopenTab extends View {
  init(_p, cx) {
    const p = props() ?? {};
    if (!p.tracker) {
      if (checking()) return selfCheck();
      openOverlay({
        mod: "reopen-tab",
        props: { tracker: true },
        kind: "window",
        key: "reopen-tab",
        keep: true,
        frame: "none",
        at: { x: 0, y: 0 },
      });
      if (p.overlay) closeOverlay(p.overlay);
      return;
    }
    // shortcut: closed tabs live in memory and are lost after a restart or layout switch; persist
    // them in shared() if that loses a tab you need.
    this.open = new Map();
    this.closed = [];
    // Process group ID -> {comms, session, at}, from probe().
    this.groups = new Map();
    // Herdr renders this window only when spaces() changes, so a command started in a tab is
    // seen by this timer before the tab can close. No redraw while the system does not show the
    // Herdr window. window() is null in a check.
    cx.timer.every(TRACK_MS, (cx) => {
      if (window()?.visible !== false) cx.notify();
    });
    cx.spawn(async (cx) => {
      for (;;) {
        if ((await nextCommand()) === "reopen") this.reopen();
        cx.notify();
      }
    });
  }

  track() {
    const all = spaces();
    const ps = panes();
    const ts = terminals();
    const now = new Map();
    for (const s of all) {
      for (const t of s.tabs) {
        // shortcut: only the first pane comes back; record the whole split tree if you need it.
        const p = ps.find((x) => x.tab === t.id);
        const term = p?.terminal && ts.find((x) => x.address === p.terminal);
        const run = term && this.running(term, s.machine);
        const tab = term && {
          space: s.id,
          machine: s.machine,
          terminal: p.terminal,
          index: t.index,
          name: t.named ? t.name : undefined,
          folder: p.cwd ?? undefined,
          run: run === undefined ? (this.open.get(t.id)?.run ?? null) : run,
        };
        // A tab without a terminal pane yet (or a mod tab) keeps what was known about it.
        const known = tab || this.open.get(t.id);
        if (known) now.set(t.id, known);
      }
    }
    const ready = new Set(
      machines()
        .filter((m) => m.layout === "ready")
        .map((m) => m.name),
    );
    const closed = [...this.closed, ...closedTabs(this.open, now, ready)];
    this.closed = notMoved(closed, ps).slice(-KEEP);
    this.open = now;
    // A process group that is no foreground any more is not probed again.
    const fgs = new Set(ts.map((x) => groupKey(machineOf(x.address), x.foreground?.pid)));
    for (const key of this.groups.keys()) if (!fgs.has(key)) this.groups.delete(key);
  }

  // What runs in a terminal now (see reopenArgv), null for a shell with nothing in it, or
  // undefined when that is not known: a finished terminal, which keeps what ran last.
  // shortcut: foreground, pid and labels are not in herdr.d.ts (terminals() is hc ls --json); if
  // every tab comes back as a shell after a Herdr upgrade, check these fields with hc get --json.
  running(term, machine) {
    const fg = term.foreground;
    if (!fg?.argv?.length) return undefined;
    // exec.sh removes the label when the agent exits, and keeps it when the container stops,
    // so that the session comes back as it does in cmux. Only a resume command of cas runs, as
    // the one cmux approval of exec.sh covers only that prefix, or one of cbx, which is cas for
    // the sandbox of Docker Sandboxes.
    const resume = term.labels?.[RESUME_LABEL];
    if (/^(cas|cbx) resume /.test(resume ?? "")) return { resume };
    // Herdr starts a tab.new argv as `fish -lic LAUNCHER fish <argv>`. The program it starts
    // gets no process group of its own, so this fish stays the foreground while the program runs.
    const started = fg.argv[2] === LAUNCHER ? fg.argv.slice(4) : null;
    const agent = fg.argv[0].split("/").pop() === term.program?.key ? term.program.key : undefined;
    if (!started && agent !== "claude") {
      return fg.pid === term.pid && term.program?.shell ? null : { argv: fg.argv, agent };
    }
    const group = this.probe(fg.pid, machine);
    if (!started) return { argv: fg.argv, agent, session: group?.session };
    // Only shells left: the started program ended, and its fish -C shell waits for input.
    if (group?.comms?.every((c) => SHELLS.has(c))) return null;
    return { argv: started, launched: true, session: group?.session };
  }

  // The processes of a process group, and the session of a Claude among them, read at most every
  // PROBE_MS. ~/.claude/sessions/<pid>.json goes when Claude exits, so it is read while it runs.
  // A group on another machine is read there: with pgrep, as -g of the Linux ps is no process
  // group, and with the Claude folder of that machine.
  probe(pgid, machine) {
    const key = groupKey(machine, pgid);
    const known = this.groups.get(key);
    if (known && Date.now() - known.at < PROBE_MS) return known;
    this.groups.set(key, { ...known, at: Date.now() });
    (async () => {
      const ps =
        machine == null
          ? await exec("ps", ["-o", "pid=,comm=", "-g", String(pgid)])
          : await exec("pgrep", ["-l", "-g", String(pgid)], { on: machine });
      const procs = parseGroup(ps.stdout);
      // An unreadable session file keeps the last session, but only while a Claude runs.
      const claudes = procs.filter((x) => x.comm === "claude");
      let session = claudes.length ? known?.session : undefined;
      for (const p of claudes) {
        const text =
          machine == null
            ? await readTextFile(`${home()}/.claude/sessions/${p.pid}.json`)
            : (await exec("sh", ["-c", REMOTE_SESSION, "sh", String(p.pid)], { on: machine }))
                .stdout;
        session = (text && JSON.parse(text).sessionId) || session;
      }
      this.groups.set(key, { comms: procs.map((x) => x.comm), session, at: Date.now() });
    })().catch(() => {});
    return known;
  }

  reopen() {
    this.track();
    const t = this.closed.pop();
    if (!t) return;
    const inSpace = spaces().some((s) => s.id === t.space);
    run("tab.new", {
      name: t.name,
      space: inSpace ? t.space : undefined,
      folder: t.folder,
      argv: reopenArgv(t.run),
    });
    // tab.new adds the tab last and selects it; move it back to its place.
    if (inSpace) run("tab.move", { index: t.index });
  }

  // Herdr renders every mod when spaces(), panes() or terminals() change.
  render() {
    if (this.open) this.track();
    return div();
  }
}
