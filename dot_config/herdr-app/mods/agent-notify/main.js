// macOS banners for agents: when an agent turns blocked or done while Herdr is not the frontmost
// app, post a macOS notification. Herdr posts its own toast for these states, but only inside its
// window. A kept, frameless window copy (props.watcher) reads agents() every 2 s; a copy opened
// with mod.open only starts that window and closes itself.
import { View, div } from "gpui-kit";
import { agents, exec, props, openOverlay, closeOverlay, checking } from "herdr";

const WANTED = new Set(["blocked", "done"]);
const HERDR = '"dev.herdr.app"';
const EVERY = 2000;

// The address -> status map of an agents() list.
function statuses(list) {
  return new Map(list.map((a) => [a.address, a.status]));
}

// One banner for each agent that turned blocked or done since before (an address -> status map).
// An agent that was not in before is new, and gets a banner only when it is in WANTED.
function banners(before, list) {
  return list
    .filter((a) => WANTED.has(a.status) && before.get(a.address) !== a.status)
    .map((a) => ({
      title: `${a.program?.name || a.app || "Agent"} ${a.status === "blocked" ? "needs you" : "finished"}`,
      body: [a.space_name, a.tab_name, a.title].filter(Boolean).join(" › "),
    }));
}

// shortcut: osascript banners show as Script Editor, and a click on one does not focus the agent;
// use terminal-notifier with -activate dev.herdr.app if you want the click to go to Herdr.
async function post({ title, body }) {
  const script = [
    "on run argv",
    "display notification (item 2 of argv) with title (item 1 of argv)",
    "end run",
  ];
  await exec("osascript", [...script.flatMap((line) => ["-e", line]), title, body]);
}

// True when Herdr is the frontmost app: then Herdr's own toast shows the change.
async function herdrInFront() {
  const r = await exec("sh", ["-c", 'lsappinfo info -only bundleID "$(lsappinfo front)"']);
  return r.stdout.includes(HERDR);
}

// Self-check of the banner rules, run by herdr-app check.
function selfCheck() {
  const ok = (cond, what) => {
    if (!cond) throw new Error("agent-notify self-check: " + what);
  };
  const a = (address, status, app) => ({
    address,
    status,
    app,
    program: { name: app === "codex" ? "Codex" : "" },
    space_name: "acme",
    tab_name: "2",
    title: "fix the build",
  });
  const before = statuses([
    a("w", "working", "codex"),
    a("b", "blocked", "pi"),
    a("i", "idle", "pi"),
  ]);
  ok(banners(before, [a("w", "done", "codex")])[0]?.title === "Codex finished", "working to done");
  ok(
    banners(before, [a("i", "blocked", "pi")])[0]?.title === "pi needs you",
    "idle to blocked, app name",
  );
  ok(banners(before, [a("b", "blocked", "pi")]).length === 0, "still blocked: no second banner");
  ok(banners(before, [a("w", "idle", "codex")]).length === 0, "idle: no banner");
  ok(
    banners(before, [a("n", "done", null)])[0]?.title === "Agent finished",
    "a new agent, no name",
  );
  ok(banners(before, [a("w", "done", "codex")])[0]?.body === "acme › 2 › fix the build", "body");
}

export default class AgentNotify extends View {
  init(_p, cx) {
    const p = props() ?? {};
    if (!p.watcher) {
      if (checking()) return selfCheck();
      openOverlay({
        mod: "agent-notify",
        props: { watcher: true },
        kind: "window",
        key: "agent-notify",
        keep: true,
        frame: "none",
        at: { x: 0, y: 0 },
      });
      if (p.overlay) closeOverlay(p.overlay);
      return;
    }
    // The agents that need you at the start get no banner.
    this.before = statuses(agents());
    this.busy = false;
    // A timer, not render: Herdr does not render a window that macOS does not show, and that is
    // when a banner is needed.
    cx.timer.every(EVERY, (cx) => {
      if (this.busy) return;
      const list = agents();
      const due = banners(this.before, list);
      this.before = statuses(list);
      if (due.length === 0) return;
      this.busy = true;
      cx.spawn(async () => {
        try {
          if (!(await herdrInFront())) for (const b of due) await post(b);
        } catch {
          // osascript or lsappinfo did not start: a missed banner is not worth an error
        } finally {
          this.busy = false;
        }
      });
    });
  }

  render() {
    return div();
  }
}
