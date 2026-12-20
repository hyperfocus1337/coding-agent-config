// The tab label rule of the tab bar. chezmoi copies this file into compact-tabs and picker-extras.
import { panes } from "herdr";

// Same as the agents mod: drops a status glyph, keeps a leading bracket or quote.
const clean = (s) =>
  (s ?? "")
    .replace(/^[^\p{L}\p{N}\p{Ps}\p{Pi}]+/u, "")
    .replace(/^\[ [!.] \] /, "")
    .trim();

// A tab Herdr named (unnamed, or after its program) follows its agent's live
// title, as the agents list does; a name the person gave stays.
// Doom's frame title (config.org, Frame title): "<buffer> – Doom Emacs", with " [<daemon>]" after
// it for a named daemon.
const EMACS = /^(.+) – Doom Emacs(?: \[[^\]]+\])?$/u;

// The pane whose title the tab label follows: its agent, else its first pane.
export const leadOf = (id) =>
  panes().find((p) => p.tab === id && p.program?.agent) ?? panes().find((p) => p.tab === id);

// The program whose icon the tab shows. A Doom frame title gets the shipped Emacs icon in the
// Emacs purple of Herdr's tile (hue): Herdr has no entry for emacsclient, and in a keys.json fish -C
// tab it sees only fish.
export const programOf = (lead) =>
  EMACS.test(lead?.title ?? "")
    ? { ...lead.program, icon: "icons/emacs.svg", tint: true, hue: "#7f5ab6" }
    : lead?.program;

export function label(tab, lead) {
  const prog = lead?.program?.name;
  const base = tab.named ? tab.name : (prog ?? "Terminal");
  // An Emacs tab shows the buffer of its frame, unless the person named the tab.
  const emacs = (!tab.named || tab.name === prog) && EMACS.exec(lead?.title ?? "");
  if (emacs) return emacs[1];
  if (!lead?.program?.agent) return base;
  const live = clean(lead.title);
  // clean() would strip a path's leading ~ or /: test the title with only its status glyph gone.
  const path = /^[~/]|^[A-Za-z]:\\/.test((lead.title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""));
  const telling =
    live &&
    live !== lead.terminal &&
    live !== prog &&
    !path &&
    !live.includes("@") &&
    live.toLowerCase() !== lead.program.key;
  return (tab.name === prog || !tab.named) && telling ? live : base;
}

// Self-check of the Emacs title rule, run by herdr-app check.
export function selfCheck() {
  const ok = (cond, what) => {
    if (!cond) throw new Error("compact-tabs self-check: " + what);
  };
  const lead = (title) => ({ title, program: { name: "emacsclient" } });
  const tab = { named: false };
  ok(label(tab, lead("config.org – Doom Emacs")) === "config.org", "shows the buffer");
  ok(label(tab, lead("*a – b* – Doom Emacs [test]")) === "*a – b*", "drops a daemon name");
  ok(label(tab, lead("vim")) === "emacsclient", "keeps the program name for another title");
  ok(
    programOf(lead("a.md – Doom Emacs")).icon === "icons/emacs.svg",
    "gives a Doom tab the Emacs icon",
  );
  ok(programOf(lead("vim")).icon === undefined, "keeps the program icon for another title");
  ok(
    label({ named: true, name: "mine" }, lead("x – Doom Emacs")) === "mine",
    "keeps a name the person gave",
  );
}
