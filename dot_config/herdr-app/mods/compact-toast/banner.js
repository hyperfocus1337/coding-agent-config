// The macOS banner of a notification. Herdr shows a toast only inside its window, so a toast that
// comes while another app is in front also goes to macOS.
import { exec } from "herdr";

const HERDR = '"dev.herdr.app"';

// The banner of the toast props p, or null for a toast with no title. A banner has one body line.
export function bannerOf(p) {
  if (!p?.title) return null;
  return { title: p.title, body: (p.body ?? "").split("\n", 1)[0] };
}

// True when Herdr is the frontmost app: then the toast itself shows the notification.
async function herdrInFront() {
  const r = await exec("sh", ["-c", 'lsappinfo info -only bundleID "$(lsappinfo front)"']);
  return r.stdout.includes(HERDR);
}

// shortcut: osascript banners show as Script Editor, and a click on one does not run the action of
// the toast; use terminal-notifier with -activate dev.herdr.app if you want the click to go to Herdr.
async function post({ title, body }) {
  const script = [
    "on run argv",
    "display notification (item 2 of argv) with title (item 1 of argv)",
    "end run",
  ];
  await exec("osascript", [...script.flatMap((line) => ["-e", line]), title, body]);
}

export async function banner(p) {
  const b = bannerOf(p);
  if (!b) return;
  try {
    if (!(await herdrInFront())) await post(b);
  } catch {
    // osascript or lsappinfo did not start: a missed banner is not worth an error
  }
}

// Self-check of the banner text, run by herdr-app check.
export function selfCheck() {
  const ok = (cond, what) => {
    if (!cond) throw new Error("compact-toast self-check: " + what);
  };
  ok(bannerOf({ title: "Codex finished", body: "acme\n2" }).body === "acme", "the first body line");
  ok(bannerOf({ title: "Saved" }).body === "", "a toast with no body");
  ok(bannerOf({ body: "x" }) === null && bannerOf(undefined) === null, "no title: no banner");
}
