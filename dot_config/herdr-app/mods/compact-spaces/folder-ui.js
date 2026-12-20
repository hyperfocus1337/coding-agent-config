// The folder rows of the spaces list, the folder menu, the edit dialog and the drop zone. The menu
// and the dialog are copies of this mod in an overlay. Ideas and code from herdr-space-folders
// (MIT, see README.md).
import { div, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import {
  spaces,
  panes,
  openOverlay,
  closeOverlay,
  props,
  pickFolder,
  home,
  layoutOptions,
} from "herdr";
import {
  folders,
  folderOf,
  drop,
  reorder,
  paint,
  toggle,
  removeFolder,
  setFolder,
  newSpaceIn,
  moveRows,
} from "./folders.js";
import { tabs, otherTabs, moveToTab } from "./tabs.js";

const MOD = "compact-spaces";
// The avatar colours, as MARK in main.js.
const MARK = {
  ansi6: "#22a99a",
  ansi3: "#e3814f",
  ansi4: "#5b8def",
  ansi5: "#8b7cf6",
  ansi2: "#3fae6a",
  ansi1: "#d9649a",
};
const URGENT = ["blocked", "done", "working"];
const NEW_FOLDER = "New folder";
// A path's last folder name: "~/code/acme/" gives "acme"; "~" and "/" give "".
const lastPart = (p) => {
  const part =
    p
      .trim()
      .replace(/[\\/]+$/, "")
      .split(/[\\/]/)
      .pop() ?? "";
  return part === "~" ? "" : part;
};

// In an overlay copy, set up the folder menu or the edit dialog and return true.
export function overlayInit(v, cx) {
  const { folderMenu, edit, machine = null, fresh = false, overlay, to, ids } = props() ?? {};
  if (folderMenu) {
    v.folderMenu = { id: folderMenu, machine, overlay, to, ids };
    return true;
  }
  if (!edit) return false;
  const f = folders(machine).list.find((x) => x.id === edit) ?? { name: NEW_FOLDER };
  v.editing = { id: edit, machine, fresh, overlay };
  v.name = InputState.new({ value: f.name ?? "" });
  v.path = InputState.new({ value: f.path ?? "", placeholder: "e.g. ~/code/acme" });
  v.match = InputState.new({ value: f.match ?? "", placeholder: "e.g. acme, ~/code/client-*" });
  // The rules follow the start folder, and the name its last part, until they get their own text.
  let mirror = !f.match || f.match === f.path;
  const named = (n) => !n || n === NEW_FOLDER || n === lastPart(v.path.value());
  let nameMirror = named(v.name.value());
  v.follow = () => {
    if (mirror) v.match.set_value(v.path.value());
    const part = lastPart(v.path.value());
    if (nameMirror && part && part !== v.name.value()) v.name.set_value(part);
  };
  v.path.on("change", (_e, cx) => {
    v.follow();
    cx.notify();
  });
  v.match.on("change", () => {
    mirror = v.match.value() === v.path.value();
  });
  v.name.on("change", () => {
    nameMirror = named(v.name.value());
  });
  for (const input of [v.name, v.path, v.match]) input.on("submit", () => saveEdit(v));
  v.name.set_selected_range({ start: 0, end: v.name.value().length });
  v.name.focus();
  cx.timer.after(300, () => v.name.focus());
  return true;
}

// The view of an overlay copy, or null in the sidebar.
export function overlayView(v, t) {
  if (v.folderMenu) return menuView(v, t);
  if (v.editing) return editView(v, t);
  return null;
}

// A new folder is made only when its dialog is saved.
const newFolder = (machine) =>
  openOverlay({
    mod: MOD,
    kind: "dialog",
    width: 460,
    props: { edit: `f${Date.now().toString(36)}`, machine, fresh: true },
  });

export const newFolderButton = (v, t) =>
  div()
    .id("folder-new")
    .size(26)
    .flex_none()
    .flex()
    .items_center()
    .justify_center()
    .rounded(6)
    .hover((s) => s.bg(t.hover).text_color(t.foreground))
    .tooltip("New folder")
    .on_click(() => newFolder(null))
    .child(svg("mods/workspace-chrome/folder-plus.svg").size(14));

// The folder icon on a machine header: a new folder of that machine (null: this computer).
export const machineFolderButton = (machine, t) =>
  div()
    .id(`folder-new-${machine ?? "local"}`)
    .flex_none()
    .px(4)
    // The padding is the hover area only; with ml(-1) the icon sits 10 px right of the +.
    .ml(-1)
    .mr(-4)
    .py(2)
    .rounded(4)
    .hover((s) => s.bg(t.hover).text_color(t.foreground))
    .tooltip(machine ? `New folder on ${machine}` : "New folder")
    .on_click((_e, cx) => {
      cx.stop_propagation();
      newFolder(machine);
    })
    .child(svg("mods/workspace-chrome/folder-plus.svg").size(12));

// Space id dropped into folder, or out of its folder with null.
export function dropInto(v, id, folder) {
  const s = spaces().find((x) => x.id === id);
  if (s) drop(s, folder, v.place(s, panes()));
}

// The rows under Move to folder in the menu of space w: the other folders its machine's list
// shows. None for a worktree, which goes with its checkout.
export function folderRows(v, w) {
  const row = v.seen.find((e) => e.id === w.id);
  return !row || row.tree ? [] : moveRows(v.folderShown?.[w.machine ?? ""] ?? [], row.folder);
}

const clearDrag = (v) => {
  v.pressed = null;
  v.over = null;
  v.overFolder = null;
  v.moving = null;
  v.overMove = null;
};

// The rows of one machine: its folders, each with its spaces, then the spaces in no folder. A
// worktree goes where its checkout goes. Adds each space to v.seen, and sets v.foldActive to the
// place of the active space's row among the returned rows, or -1.
export function foldered(v, rows, machine, t, collapsed, draw) {
  const f = folders(machine);
  const ps = panes();
  let parent = null;
  const placed = rows.map((r) => {
    if (!r.tree) parent = folderOf(r.w, f, v.place(r.w, ps));
    return { ...r, folder: parent };
  });
  const out = [];
  v.foldActive = -1;
  const add = (r, away) => {
    v.seen.push({
      id: r.w.id,
      machine: r.w.machine ?? null,
      folder: r.folder,
      tree: Boolean(r.tree),
      shown: !away,
    });
    if (away) return;
    if (r.w.active) v.foldActive = out.length;
    out.push(draw(r));
  };
  v.folderSpaces = {};
  // The folders this list shows, for Move to folder in the space menu.
  const shown = ((v.folderShown ??= {})[machine ?? ""] = []);
  f.list.forEach((x, n) => {
    const all = placed.filter((r) => r.folder === x.id);
    const ids = all.map((r) => r.w.id);
    v.folderSpaces[x.id] = ids;
    // A row of another sidebar tab is away. A folder shows in the tabs of its spaces; an empty
    // folder shows in every tab.
    const inside = all.filter((r) => !r.away);
    if (all.length && !inside.length) return;
    shown.push(x);
    out.push(folderHead(v, x, n, machine, inside, ids, t, collapsed));
    for (const r of inside) add(r, x.folded);
  });
  for (const r of placed) if (!r.folder && !r.away) add(r, false);
  return out;
}

// ids: every space of the folder, also those of another sidebar tab.
function folderHead(v, f, n, machine, inside, ids, t, collapsed) {
  const status = URGENT.find((s) => inside.some((r) => r.w.status === s));
  const spinners = layoutOptions().agent_spinners !== false;
  const tile = h_flex()
    .size(18)
    .flex_none()
    .rounded(5)
    .items_center()
    .justify_center()
    .bg(f.color ? (MARK[f.color] ?? f.color) : t.dim)
    .child(svg("mods/workspace-chrome/folder.svg").size(13).text_color("#ffffff"));
  const menu = () => {
    // The tabs under Move to tab: all but the shown one; none with no space to move.
    const to = ids.length ? otherTabs() : [];
    openOverlay({
      mod: MOD,
      kind: "popup",
      width: 210,
      // The two lines and the caption take 43 px, each tab 31 px.
      height: to.length ? 203 + 31 * to.length : 160,
      props: { folderMenu: f.id, machine, to: to.map((x) => x.id), ids },
    });
  };
  if (collapsed) {
    // In the first column of the space cells (lead in main.js), which takes an item 26 px wide.
    return v.lead(
      h_flex()
        .id(`folder-${f.id}`)
        .w(26)
        .h(26)
        .rounded(6)
        .justify_center()
        .items_center()
        .hover((s) => s.bg(t.hover))
        .tooltip(f.name)
        .on_click(() => toggle(machine, f.id))
        .on_mouse_down("right", menu)
        .child(tile),
    );
  }
  const target = v.pressed !== null && v.overFolder === f.id;
  // A folder dragged over this one: a line where it would go, as for spaces.
  const moving = v.moving;
  const aimed = moving && moving.id !== f.id && v.overMove === f.id;
  return (
    h_flex()
      .relative()
      .id(`folder-${f.id}`)
      .h(30)
      .flex_none()
      .px(8)
      .gap(9)
      .items_center()
      .rounded(8)
      .text_color(t.foreground)
      .cursor_pointer()
      .when(target, (el) => el.bg(t.selected).border_1().border_color(t.accent))
      .when(!target, (el) => el.hover((s) => s.bg(t.hover)))
      .when(Boolean(moving) && moving.id === f.id && v.overMove !== f.id, (el) => el.opacity(0.5))
      .when(Boolean(aimed), (el) =>
        el.child(
          div()
            .absolute()
            .left(0)
            .right(0)
            .h(2)
            .bg(t.accent)
            .when(moving.index < n, (line) => line.bottom(0))
            .when(moving.index > n, (line) => line.top(0)),
        ),
      )
      .on_mouse_down("left", () => {
        v.moving = { machine, id: f.id, index: n };
        v.overMove = f.id;
      })
      .on_mouse_move((_e, cx) => {
        if (v.pressed !== null && v.overFolder !== f.id) {
          v.overFolder = f.id;
          v.over = null;
          cx.notify();
        }
        const over = v.moving && (v.moving.machine ?? null) === (machine ?? null) ? f.id : null;
        if (v.moving && v.overMove !== over) {
          v.overMove = over;
          cx.notify();
        }
      })
      .on_mouse_up("left", (_e, cx) => {
        if (v.pressed !== null) dropInto(v, v.pressed, f.id);
        else if (v.moving && v.moving.id !== f.id && v.overMove === f.id)
          reorder(machine, v.moving.id, f.id);
        clearDrag(v);
        cx.notify();
      })
      .on_click(() => toggle(machine, f.id))
      .on_mouse_down("right", menu)
      .child(tile)
      .child(div().flex_1().min_w(0).truncate().font_medium().child(f.name))
      // Folded, it still shows when something in it works or needs you.
      // The Agent spinners switch of the layout; off, working gets a dot as the other states do.
      .when(f.folded && status === "working" && spinners, (el) =>
        el.child(
          svg("mods/workspace-chrome/spinner.svg")
            .size(11)
            .flex_none()
            .text_color(t.working)
            .spin(900),
        ),
      )
      .when(f.folded && Boolean(status) && (status !== "working" || !spinners), (el) =>
        el.child(
          div()
            .flex_none()
            .text_color(t[status] ?? t.unknown)
            .child("●"),
        ),
      )
      // In a slim sidebar (v.slim, under 160 px) the name gets the room: no +, no count, and the
      // chevron only while the folder is folded.
      .when(!v.slim, (el) =>
        el
          .child(
            div()
              .id(`folder-add-${f.id}`)
              .flex_none()
              .px(4)
              .rounded(4)
              .text_color(t.dim)
              .hover((s) => s.bg(t.hover).text_color(t.foreground))
              .tooltip("New space here")
              .on_click((_e, cx) => {
                cx.stop_propagation();
                newSpaceIn(machine, f.id);
              })
              .child("+"),
          )
          .child(div().flex_none().text_size(11.5).text_color(t.dim).child(String(inside.length))),
      )
      .when(!v.slim || f.folded, (el) =>
        el.child(
          svg(`mods/workspace-chrome/chevron-${f.folded ? "right" : "down"}.svg`)
            .size(11)
            .flex_none()
            .text_color(t.dim),
        ),
      )
  );
}

// While a space in a folder is dragged: a place under the list to drop it out of the folder.
export function dropZone(v, t, collapsed) {
  const s = v.pressed !== null && !collapsed ? spaces().find((x) => x.id === v.pressed) : null;
  const machine = s?.machine ?? null;
  if (!s || !folderOf(s, folders(machine), v.place(s, panes()))) return [];
  const on = v.overFolder === "out";
  return [
    div()
      .id("folder-out")
      .mt(6)
      .h(34)
      .flex_none()
      .flex()
      .items_center()
      .justify_center()
      .rounded(8)
      .border_1()
      .border_dashed()
      .border_color(on ? t.accent : t.border)
      .text_size(12)
      .text_color(on ? t.foreground : t.dim)
      .on_mouse_move((_e, cx) => {
        if (!on) {
          v.overFolder = "out";
          v.over = null;
          cx.notify();
        }
      })
      .child("Drop here to take it out of its folder"),
  ];
}

function menuView(v, t) {
  const { id, machine, overlay, to, ids } = v.folderMenu;
  // A tab under Move to tab does what a drag of the folder onto that tab does: all its spaces go
  // there.
  const targets = tabs().list.filter((x) => to?.includes(x.id));
  const line = () => div().h(1).flex_none().mx(5).my(4).bg(t.border);
  // The icons and their place are those of the space menu (compact-menu).
  const item = (key, icon, label, action) =>
    h_flex()
      .id(key)
      .h(30)
      .px(8)
      .gap(9)
      .items_center()
      .rounded(6)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_click(() => {
        closeOverlay(overlay);
        action();
      })
      .child(svg(`mods/workspace-chrome/${icon}.svg`).size(14).flex_none().text_color(t.muted))
      .child(label);
  const current = folders(machine).list.find((x) => x.id === id)?.color ?? null;
  const swatch = (color) =>
    div()
      .id(`folder-color-${color ?? "grey"}`)
      .size(20)
      .flex_none()
      .rounded(10)
      .cursor_pointer()
      .bg(color ? MARK[color] : t.dim)
      .border_2()
      .border_color(color === current ? t.foreground : t.popover)
      .hover((s) => s.border_color(t.muted))
      .on_click(() => {
        paint(machine, id, color);
        closeOverlay(overlay);
      });
  return v_flex()
    .id("folder-menu")
    .size_full()
    .p(5)
    .gap(1)
    .bg(t.popover)
    .text_color(t.foreground)
    .text_size(12.5)
    .child(
      h_flex()
        .px(8)
        .pt(6)
        .pb(8)
        .gap(6)
        .items_center()
        .children([null, ...Object.keys(MARK)].map(swatch)),
    )
    .child(item("folder-space", "plus", "New space here", () => newSpaceIn(machine, id)))
    .child(
      item("folder-edit", "square-pen", "Edit folder…", () =>
        openOverlay({ mod: MOD, kind: "dialog", width: 460, props: { edit: id, machine } }),
      ),
    )
    .when(targets.length > 0, (el) =>
      el
        .child(line())
        .child(
          div()
            .h(22)
            .flex_none()
            .px(8)
            .flex()
            .items_center()
            .text_size(11)
            .text_color(t.dim)
            .child("Move to tab"),
        )
        .children(
          targets.map((x) =>
            item(`folder-tab-${x.id}`, "chevron-right", x.name, () => moveToTab(ids, x.id)),
          ),
        )
        .child(line()),
    )
    .child(item("folder-delete", "x", "Delete folder", () => removeFolder(machine, id)));
}

function saveEdit(v) {
  const { id, machine, fresh, overlay } = v.editing;
  setFolder(machine, id, fresh, {
    name: v.name.value().trim(),
    path: v.path.value().trim() || null,
    match: v.match.value().trim() || null,
  });
  closeOverlay(overlay);
}

// The system folder picker, for this computer: the home written as "~".
function choose(v, cx) {
  cx.spawn(async (cx) => {
    const picked = await pickFolder({ prompt: "Start new spaces in" });
    if (!picked) return;
    v.path.set_value(picked.startsWith(home()) ? `~${picked.slice(home().length)}` : picked);
    v.follow();
    cx.notify();
  });
}

function editView(v, t) {
  const { machine, overlay } = v.editing;
  const button = (key, label, primary, action) =>
    h_flex()
      .id(key)
      .h(32)
      .px(14)
      .flex_none()
      .items_center()
      .rounded(8)
      .border_1()
      .border_color(primary ? t.solid : t.input)
      .bg(primary ? t.solid : t.raised)
      .text_color(primary ? t.solid_foreground : t.foreground)
      .text_size(12.5)
      .font_medium()
      .cursor_pointer()
      .hover((s) => s.opacity(0.88))
      .on_click(action)
      .child(label);
  const field = (label, input, hint, extra = null) =>
    v_flex()
      .gap(6)
      .child(div().text_size(12).font_medium().text_color(t.muted).child(label))
      .child(
        h_flex()
          .gap(8)
          .child(
            div()
              .flex_1()
              .min_w(0)
              .h(34)
              .px(10)
              .flex()
              .items_center()
              .rounded(8)
              .border_1()
              .border_color(t.input)
              .bg(t.background)
              .child(Input.new(input).w_full().text_size(13).text_color(t.foreground)),
          )
          .when(Boolean(extra), (el) => el.child(extra)),
      )
      .when(Boolean(hint), (el) => el.child(div().text_size(11.5).text_color(t.dim).child(hint)));
  return v_flex()
    .id("folder-edit")
    .w_full()
    .p(20)
    .gap(16)
    .bg(t.popover)
    .text_color(t.foreground)
    .on_key_down((e, cx) => {
      if (e.key === "escape") {
        closeOverlay(overlay);
        cx.stop_propagation();
      }
    })
    .child(div().text_size(15).font_semibold().child("Edit folder"))
    .child(field("Name", v.name, null))
    .child(
      field(
        "Start new spaces in",
        v.path,
        "Its + and New space here open a space there.",
        machine ? null : button("folder-choose", "Choose…", false, (_e, cx) => choose(v, cx)),
      ),
    )
    .child(
      field(
        "Collect spaces from",
        v.match,
        "Spaces that work in these folders go in this one. Comma-separated: a folder name such as acme, or a path such as ~/code/client-*.",
      ),
    )
    .child(
      h_flex()
        .pt(4)
        .gap(8)
        .justify_end()
        .child(button("folder-cancel", "Cancel", false, () => closeOverlay(overlay)))
        .child(button("folder-save", "Save", true, () => saveEdit(v))),
    );
}
