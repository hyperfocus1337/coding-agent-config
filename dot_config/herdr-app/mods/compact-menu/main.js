// compact-menu: a clone of the shipped menu mod. compact-spaces opens it for a space, with the
// props moveTo: [{ id, name }], the sidebar tabs under Move to tab, ids, the spaces that go
// there, and folders: [{ id, name }], the rows under Move to folder (id null: out of its folder).
// The compact layout names it as its terminal_menu, so it is also the right-click menu of a
// terminal, with Move to new tab for a pane of a split tab (the pane-to-tab mod). compact-tabs
// opens it for a tab, with Move into current tab for a tab of one terminal pane. The shown tab of
// one pane has Move into left tab, or right tab, in both menus. The menu of a tab also has Move to
// space…, which opens the dialog of the tab-to-space mod.
// Each change has a "compact-menu" comment. See README.md.
//
// Context menus (Herdr's items). Opened as a popup with
// props { tab: "pane" | "tab" | "space" | "global", target }.
// ↑/↓ move, Enter runs, Esc closes. An item is [label, command, args];
// a command "worktree" opens the worktree dialog instead.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { run, props, closeOverlay, openOverlay, theme, keys, window, terminals, spaces, panes, exec, setShared } from "herdr"; // compact-menu: setShared
import { moveToTab } from "./tabs.js"; // compact-menu
import { drop } from "./folders.js"; // compact-menu

// Where a space is now: its first terminal's live folder, else where it was made.
function place(s) {
  const tabs = new Set((s.tabs ?? []).map((c) => c.id));
  return panes().find((p) => tabs.has(p.tab) && p.cwd)?.cwd || s.folder;
}

// A space's checkout: "main" (a repo's own), "linked" (a worktree), or null.
async function checkout(folder, on) {
  const top = await exec("git", ["rev-parse", "--show-toplevel"], { cwd: folder, on });
  const common = await exec("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: folder, on });
  if (top.code !== 0 || common.code !== 0) return null;
  return common.stdout.trim() === `${top.stdout.trim()}/.git` ? "main" : "linked";
}

// compact-menu: the row that puts a one-pane tab into the tab beside it, as pane-to-tab.join does:
// the tab on its left, or the tab on its right for the first tab. Settled tabs do not count.
function joinRow(tab, args) {
  const inTab = panes().filter((pane) => pane.tab === tab);
  const tabs = spaces().find((s) => s.tabs.some((t) => t.id === tab))?.tabs ?? [];
  const at = tabs.findIndex((t) => t.id === tab);
  const side = tabs.slice(0, at).some((t) => !t.settled) ? "left" : tabs.slice(at + 1).some((t) => !t.settled) ? "right" : null;
  return inTab.length === 1 && inTab[0].terminal && side ? [[`Move into ${side} tab`, "pane-to-tab.join", args]] : [];
}

function items(p, git) {
  p = p ?? {};
  const tg = p.target ?? {};
  switch (p.tab) {
    case "pane": {
      // A kept sub-agent can go back under its parent, still running.
      const all = terminals();
      const term = all.find((t) => t.address === tg.terminal);
      const parent = term?.parent && all.find((t) => t.address === term.parent);
      // Once they go to the program, Shift+right-click still opens this menu.
      const toProgram = term?.labels?.["herdr.right-click"] === "program";
      // A terminal shown outside a tab (a layout terminal block, a window) has
      // no pane to split, zoom or close: its pane is the block's id.
      const inTab = panes().some((pane) => pane.pane === tg.pane);
      // compact-menu: a terminal pane of a split tab can go to a tab of its own.
      const own = panes().find((pane) => pane.pane === tg.pane);
      const split = Boolean(own?.terminal) && panes().filter((pane) => pane.tab === own.tab).length > 1;
      return [
        ...(inTab
          ? [
              ["Rename", "pane.rename", { pane: tg.pane }],
              ["Split right", "pane.split", { direction: "right", pane: tg.pane }],
              ["Split down", "pane.split", { direction: "down", pane: tg.pane }],
              ["Zoom", "pane.zoom", { pane: tg.pane }],
            ]
          : []),
        ...(split ? [["Move to new tab", "pane-to-tab.move", { pane: tg.pane }]] : []), // compact-menu
        ...joinRow(own?.tab, { pane: tg.pane }), // compact-menu
        ...(term
          ? [
              toProgram
                ? ["Use Herdr right-click menu", "terminal.right_click", { terminal: term.address, to: "menu" }]
                : ["Send right-clicks to pane", "terminal.right_click", { terminal: term.address, to: "program" }],
            ]
          : []),
        ...(parent ? [[`Send back to ${parent.name || parent.address}`, "terminal.park", { terminal: term.address }]] : []),
        ...(inTab ? [["Close pane", "pane.close", { pane: tg.pane }]] : []),
      ];
    }
    case "tab": {
      // compact-menu: a tab of one terminal pane can go into the shown tab of its space, as a split.
      // The shown tab can go into the tab beside it.
      const inTab = panes().filter((pane) => pane.tab === tg.id);
      const space = spaces().find((s) => s.id === tg.space);
      const joins = inTab.length === 1 && Boolean(inTab[0].terminal) && Boolean(space?.active) && space.tabs.some((t) => t.active && t.id !== tg.id);
      // compact-menu: a tab of terminal panes can go to another space of this computer, as in
      // movable and targets of the tab-to-space mod.
      const toSpace = inTab.length > 0 && inTab.every((pane) => pane.terminal) && Boolean(space) && !space.machine && spaces().some((s) => s.id !== space.id && !s.machine);
      return [
        ["Rename", "tab.rename", { id: tg.id }],
        ["New tab", "tab.new", { space: tg.space }],
        ...(joins ? [["Move into current tab", "pane-to-tab.pull", { tab: tg.id }]] : []), // compact-menu
        ...(space?.active && space.tabs.some((t) => t.active && t.id === tg.id) ? joinRow(tg.id, {}) : []), // compact-menu
        ...(toSpace ? [["Move to space…", "tab-to-space.choose", { tab: tg.id }]] : []), // compact-menu
        ["Close", "tab.close", { id: tg.id }],
      ];
    }
    case "space":
      return [
        ["Rename", "space.rename", { id: tg.id }],
        ...(git ? [["New worktree", "worktree", { space: tg.id, action: "new" }], ["Open worktree", "worktree", { space: tg.id, action: "open" }]] : []),
        ...(git === "linked" ? [["Remove worktree", "worktree", { space: tg.id, action: "remove" }]] : []),
        ...(p.folders ?? []).map((x) => [x.name, "folder-move", { id: tg.id, folder: x.id }]), // compact-menu
        ...(p.moveTo ?? []).map((x) => [x.name, "tab-move", { ids: p.ids ?? [tg.id], tab: x.id }]), // compact-menu
        ["Close", "space.close", { id: tg.id }],
      ];
    default:
      return [
        ["New space", "space.new", {}],
        ["Keybinds", "app.help", {}],
        ["Theme: graphite", "app.theme", { name: "graphite" }],
        ["Theme: ink", "app.theme", { name: "ink" }],
        ["Theme: moss", "app.theme", { name: "moss" }],
        ["Theme: atom one dark", "app.theme", { name: "atom-one-dark" }],
      ];
  }
}

// compact-menu: space id into a folder, or out of its folder with null, as a drag does.
function moveToFolder(id, folder) {
  const s = spaces().find((x) => x.id === id);
  if (s) drop(s, folder, place(s));
}
const CAPTION = { "folder-move": "Move to folder", "tab-move": "Move to tab" }; // compact-menu

function menuIcon(command, args) {
  const name = command.endsWith(".close") ? "x" : command.endsWith(".rename") ? "square-pen" : command.endsWith(".new") ? "plus" : command === "worktree" ? "git-branch" : command === "folder-move" ? (args?.folder ? "folder" : "minus") : command === "tab-move" || command === "pane-to-tab.move" || command === "tab-to-space.choose" ? "chevron-right" : command === "app.help" ? "terminal" : command === "app.theme" ? "settings" : command === "pane.split" || command === "pane-to-tab.pull" || command === "pane-to-tab.join" ? (args?.direction === "down" ? "panel-bottom" : "panel-right") : command === "pane.zoom" ? "square" : "terminal";
  return `mods/workspace-chrome/${name}.svg`;
}

function formatShortcut(keys, mac) {
  const labels = mac
    ? { control: "⌃", alt: "⌥", shift: "⇧", platform: "⌘", function: "Fn" }
    : { control: "Ctrl", alt: "Alt", shift: "⇧", platform: "Super", function: "Fn" };
  const modifier = new Map([
    ["ctrl", "control"], ["alt", "alt"], ["shift", "shift"], ["fn", "function"],
    ["cmd", "platform"], ["super", "platform"], ["win", "platform"],
    ["secondary", mac ? "platform" : "control"],
  ]);
  const keyLabels = new Map([...Object.entries(labels), ["escape", "Esc"], ["pageup", "Page Up"], ["pagedown", "Page Down"]]);
  const lowerAscii = text => text.replace(/[A-Z]/g, letter => letter.toLowerCase());

  return (keys ?? "").split(/\p{White_Space}+/u).filter(Boolean).map(stroke => {
    const parts = stroke.split("-");
    const held = new Set();
    let key;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const lower = lowerAscii(part);
      const mod = modifier.get(lower);
      if (mod) {
        held.add(mod);
      } else if (i === parts.length - 1) {
        if (/^[A-Z]$/.test(part)) held.add("shift");
        key = lower;
      } else if (parts[i + 1] === "" && stroke.endsWith("-")) {
        key = "-";
        break;
      } else if (parts[i + 1].length > 1 && parts[i + 1].startsWith(">")) {
        key = part;
        i++;
      } else {
        return stroke;
      }
    }
    // A modifier-only stroke presses the first held key in GPUI's priority order.
    if (key === undefined) {
      key = ["shift", "control", "alt", "platform", "function"].find(mod => held.has(mod));
      if (key === undefined) return stroke;
      held.delete(key);
    }
    const first = [...key][0] ?? "";
    const label = keyLabels.get(key) ?? first.toUpperCase() + key.slice(first.length);
    return [...Object.keys(labels).filter(mod => held.has(mod)).map(mod => labels[mod]), label].join(mac ? "" : " ");
  }).join(", ");
}

// The key bound to a command, for the hint on the right.
function shortcut(name, args) {
  // `pane.split:right` binds pane.split with { direction: "right" }.
  const value = args && Object.values(args)[0];
  const k = keys().find((b) => b.section === "global" && (b.action === name || b.action === `${name}:${value}`));
  return formatShortcut(k?.keys, window()?.platform === "macos");
}

export default class Menu extends View {
  init(_props, cx) {
    this.at = 0;
    this.git = null;
    this.handle = cx.focus_handle();
    this.handle.focus();
    const p = props();
    // compact-menu: the rows of a terminal and of a tab are made one time. panes() and spaces() are
    // live, and a row that goes away while the menu is open puts Close where the row under it was.
    this.fixed = p?.tab === "pane" || p?.tab === "tab" ? items(p, null) : null;
    const space = p?.tab === "space" && spaces().find((s) => s.id === p.target?.id);
    const folder = space && place(space);
    if (folder)
      cx.spawn(async (cx) => {
        this.git = await checkout(folder, space.machine).catch(() => null);
        cx.notify();
      });
  }

  choose(i, _cx) { // compact-menu: the name, for the lint check
    const it = (this.fixed ?? items(props(), this.git))[i]; // compact-menu
    if (!it) return;
    closeOverlay(props()?.overlay);
    if (it[1] === "worktree") openOverlay({ mod: "worktree", kind: "dialog", ...(it[2].action === "open" ? { width: 560, height: 480 } : { width: 440, height: 260 }), props: it[2] });
    else if (it[1] === "tab-move") moveToTab(it[2].ids, it[2].tab); // compact-menu
    else if (it[1] === "folder-move") moveToFolder(it[2].id, it[2].folder); // compact-menu
    // compact-menu: the pane-to-tab mod moves the focused pane, so the clicked pane gets focus first.
    else if (it[1] === "pane-to-tab.move") { run("pane.focus", it[2]); run(it[1]); }
    // compact-menu: a mod command takes no arguments, so the tab goes to pane-to-tab in shared().
    else if (it[1] === "pane-to-tab.join") run(it[1]); // compact-menu: it moves the shown tab
    else if (it[1] === "pane-to-tab.pull") { setShared("pane-to-tab.pull", it[2].tab); run(it[1]); }
    // compact-menu: the command opens the dialog for the shown tab, so the menu opens it for the
    // clicked tab. 460 is WIDTH of the tab-to-space mod.
    else if (it[1] === "tab-to-space.choose") openOverlay({ mod: "tab-to-space", kind: "dialog", width: 460, props: it[2] });
    else run(it[1], it[2]);
  }

  render(_cx) { // compact-menu: the name, for the lint check
    const t = theme();
    const list = this.fixed ?? items(props(), this.git); // compact-menu
    return v_flex()
      .id("menu")
      .track_focus(this.handle)
      .w_full()
      .min_h(0)
      .p(5)
      .bg(t.popover)
      .text_size(12.8)
      .on_key_down((e, cx) => {
        if (e.key === "down") this.at = (this.at + 1) % list.length;
        else if (e.key === "up") this.at = (this.at + list.length - 1) % list.length;
        else if (e.key === "enter") this.choose(this.at, cx);
        else if (e.key === "escape") closeOverlay(props().overlay);
        else return;
        cx.notify();
      })
      .children(
        list.map((it, i) =>
          v_flex()
            .when(i > 0 && (it[1].endsWith(".close") || it[1] === "app.help" || (it[1] === "app.theme" && list[i - 1][1] !== "app.theme")), el => el.child(div().mx(7).my(4).h(1).bg(t.border)))
            // compact-menu: a line and a caption over the first folder and the first tab.
            .when(Boolean(CAPTION[it[1]]) && list[i - 1]?.[1] !== it[1], el => el.child(div().mx(7).my(4).h(1).bg(t.border)).child(div().h(22).px(8).flex().items_center().text_size(11).text_color(t.dim).child(CAPTION[it[1]])))
            .child(h_flex()
            .id(`mi-${i}`)
            .h(31)
            .px(8)
            .gap(9)
            .rounded(7)
            .items_center()
            .justify_between()
            .text_color(t.foreground)
            .when(i === this.at, (el) => el.bg(t.selected))
            .hover((s) => s.bg(t.hover))
            .on_click((_e, cx) => this.choose(i, cx))
            .child(svg(menuIcon(it[1], it[2])).size(14).flex_none().text_color(t.muted))
            .child(div().flex_1().child(it[0]))
            .child(div().text_size(11).text_color(t.dim).child(shortcut(it[1], it[2])))),
        ),
      );
  }
}
