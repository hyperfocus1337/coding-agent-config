// The sidebar tabs above the spaces and agents lists, the tab menu and the name dialog. The menu
// and the dialog are copies of compact-spaces in an overlay, as for folders. chezmoi copies this
// file into compact-spaces and compact-agents; compact-agents calls tabBar without the drop targets
// for spaces and folders.
import { div, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, ScrollHandle } from "gpui-base";
import { spaces, openOverlay, closeOverlay, props, shared } from "herdr";
import {
  tabs,
  tabsOn,
  tabOf,
  selectTab,
  moveToTab,
  moveTab,
  setTab,
  removeTab,
  otherTabs,
  withTrees,
} from "./tabs.js";

const MOD = "compact-spaces";
const URGENT = ["blocked", "done"];
// The tab that a drag moves to another place: { id, over }. over: the tab under the pointer, null
// while the pointer is outside the header. Each list has its own copy.
let drag = null;
// The header space of the list title at the left, and of the header button with its padding at the
// right. The tabs sit between them, the same in both lists.
const LEFT = 60;
const RIGHT = 37;
// True while the Spaces header also shows New folder, 28 px more at the right. The spaces list
// sets it, so the agents list gives its tabs the same place.
export const FOLDER_BUTTON = "compact-spaces.folder-button";
// The scroll place of the tabs, and the tab it showed last with its index. Herdr makes no handle
// during a render, so the module makes it when it loads.
const scroll = ScrollHandle.new();
let revealed = null;

// In an overlay copy, set up the tab menu or the name dialog and return true.
export function tabOverlayInit(v, cx) {
  const { tabMenu, tabEdit, overlay } = props() ?? {};
  if (tabMenu) {
    v.tabMenu = { id: tabMenu, overlay };
    return true;
  }
  if (!tabEdit) return false;
  v.tabEditing = { id: tabEdit, overlay };
  v.tabName = InputState.new({ value: tabs().list.find((x) => x.id === tabEdit)?.name ?? "" });
  v.tabName.on("submit", () => saveTab(v));
  v.tabName.set_selected_range({ start: 0, end: v.tabName.value().length });
  v.tabName.focus();
  cx.timer.after(300, () => v.tabName.focus());
  return true;
}

// The view of an overlay copy, or null in the sidebar.
export const tabOverlayView = (v, t) =>
  v.tabMenu ? menuView(v, t) : v.tabEditing ? editView(v, t) : null;

// The tabs of a list header, in the middle of the space between the list title and the header
// button, at the same place in both lists. In a sidebar too narrow for them, they scroll and keep
// the shown tab in view. The header must be relative(); top and bottom: its vertical padding. v:
// the spaces list, which takes a dragged space or folder on a tab; null in the agents list. slim:
// the header shows no title, so the tabs start at its left padding.
export function tabBar(v, t, top = 0, bottom = 0, slim = false) {
  if (!tabsOn()) return [];
  const s = tabs();
  const at = s.list.findIndex((x) => x.id === s.active);
  if (revealed !== `${at}:${s.active}`) {
    revealed = `${at}:${s.active}`;
    if (at >= 0) scroll.scroll_to_item(at);
  }
  return [
    h_flex()
      .absolute()
      .left(slim ? 16 : LEFT)
      .right(RIGHT + (shared(FOLDER_BUTTON) ? 28 : 0))
      .top(top)
      .bottom(bottom)
      .items_center()
      .justify_center()
      .text_size(11.5)
      .text_color(t.dim)
      // A tab drag ends on a release anywhere. Outside the header, it moves nothing.
      .on_window_mouse_move((e, cx) => {
        const p = e.local_position;
        const inside = p.x >= 0 && p.y >= 0 && p.x <= e.bounds.width && p.y <= e.bounds.height;
        if (!drag || inside || drag.over === null) return;
        drag.over = null;
        cx.notify();
      })
      .on_window_mouse_up("left", (_e, cx) => {
        if (!drag) return;
        if (drag.over && drag.over !== drag.id) moveTab(drag.id, drag.over);
        drag = null;
        cx.notify();
      })
      .child(
        // As wide as its tabs, so the bar centres it, and no wider than the bar.
        h_flex()
          .id("sidebar-tabs")
          .min_w(0)
          .gap(2)
          .items_center()
          .overflow_x_scroll()
          .track_scroll(scroll)
          .on_size_change((_size, cx) => {
            if (at < 0) return;
            scroll.scroll_to_item(at);
            cx.notify();
          })
          .children(tabStrip(v, t)),
      ),
  ];
}

function tabStrip(v, t) {
  const s = tabs();
  const sp = spaces();
  const dragging = v && (v.pressed !== null || v.moving);
  const from = drag ? s.list.findIndex((x) => x.id === drag.id) : -1;
  const end = s.list.length - 1;
  return s.list.map((x, n) => {
    const on = x.id === s.active;
    // A tab that does not show says when a space in it needs you.
    const alert = on
      ? null
      : URGENT.find((st) => sp.some((w) => w.status === st && tabOf(s, w.id) === x.id));
    const target = dragging && v.overTab === x.id;
    // A tab dragged over this one: a line where it would go, as for folders.
    const aimed = from >= 0 && from !== n && drag.over === x.id;
    // Rename and New, then Move left, Move right and Delete where they apply.
    const rows = 2 + [n > 0, n < end, end > 0].filter(Boolean).length;
    return h_flex()
      .relative()
      .id(`sidebar-tab-${x.id}`)
      .h(22)
      .px(7)
      .gap(4)
      .flex_none()
      .items_center()
      .rounded(6)
      .cursor_pointer()
      .when(on, (el) => el.bg(t.selected).text_color(t.foreground))
      .when(!on, (el) => el.hover((st) => st.bg(t.hover).text_color(t.foreground)))
      .when(Boolean(target), (el) => el.border_1().border_color(t.accent))
      .when(from === n && drag.over !== x.id, (el) => el.opacity(0.5))
      .when(aimed, (el) =>
        el.child(
          div()
            .absolute()
            .top(0)
            .bottom(0)
            .w(2)
            .bg(t.accent)
            .when(from < n, (line) => line.right(0))
            .when(from > n, (line) => line.left(0)),
        ),
      )
      .on_mouse_down("left", () => {
        drag = { id: x.id, over: x.id };
      })
      .on_mouse_move((_e, cx) => {
        if (drag && drag.over !== x.id) {
          drag.over = x.id;
          cx.notify();
        }
        if (v && (v.pressed !== null || v.moving) && v.overTab !== x.id) {
          v.overTab = x.id;
          v.over = null;
          cx.notify();
        }
      })
      .when(Boolean(v), (el) =>
        el.on_mouse_up("left", (_e, cx) => {
          if (v.pressed !== null) moveToTab(withTrees(v.seen, v.pressed), x.id);
          else if (v.moving) moveToTab(v.folderSpaces?.[v.moving.id] ?? [], x.id);
          v.pressed = null;
          v.over = null;
          v.overFolder = null;
          v.moving = null;
          v.overMove = null;
          v.overTab = null;
          cx.notify();
        }),
      )
      .on_click(() => selectTab(x.id))
      .on_mouse_down("right", () =>
        openOverlay({
          mod: MOD,
          kind: "popup",
          width: 180,
          height: 37 + 31 * rows,
          props: { tabMenu: x.id },
        }),
      )
      .child(x.name)
      .when(Boolean(alert), (el) =>
        el.child(
          div()
            .text_color(t[alert] ?? t.unknown)
            .child("●"),
        ),
      );
  });
}

// The right-click menu of a space row: the compact-menu mod, Herdr's menu with the rows into under
// Move to folder (folderRows of folder-ui.js) and the other tabs under Move to tab. A worktree row
// gets no tabs, because it goes with its checkout. A popup is as tall as its items; height is only
// the most.
export function spaceMenu(v, w, into = []) {
  const to = v.seen.find((e) => e.id === w.id)?.tree ? [] : otherTabs();
  openOverlay({
    mod: "compact-menu",
    kind: "popup",
    width: 200,
    // Each section adds a line and a caption (31 px) and 31 px for each row.
    height: 260 + 31 * (to.length + 1) + (into.length ? 31 * (into.length + 1) : 0),
    props: {
      tab: "space",
      target: { id: w.id },
      moveTo: to,
      ids: withTrees(v.seen, w.id),
      folders: into,
    },
  });
}

const newTab = () =>
  openOverlay({
    mod: MOD,
    kind: "dialog",
    width: 360,
    props: { tabEdit: `t${Date.now().toString(36)}` },
  });

function menuView(v, t) {
  const { id, overlay } = v.tabMenu;
  const list = tabs().list;
  const n = list.findIndex((x) => x.id === id);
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
  return v_flex()
    .id("tab-menu")
    .size_full()
    .p(5)
    .gap(1)
    .bg(t.popover)
    .text_color(t.foreground)
    .text_size(12.5)
    .child(
      item("tab-rename", "square-pen", "Rename tab…", () =>
        openOverlay({ mod: MOD, kind: "dialog", width: 360, props: { tabEdit: id } }),
      ),
    )
    .child(item("tab-new", "plus", "New tab…", newTab))
    .when(n > 0, (el) =>
      el.child(item("tab-left", "chevron-left", "Move left", () => moveTab(id, list[n - 1].id))),
    )
    .when(n >= 0 && n < list.length - 1, (el) =>
      el.child(item("tab-right", "chevron-right", "Move right", () => moveTab(id, list[n + 1].id))),
    )
    .when(list.length > 1, (el) =>
      el.child(item("tab-delete", "x", "Delete tab", () => removeTab(id))),
    );
}

function saveTab(v) {
  const { id, overlay } = v.tabEditing;
  const name = v.tabName.value().trim();
  if (name) setTab(id, name);
  closeOverlay(overlay);
}

function editView(v, t) {
  const { overlay } = v.tabEditing;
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
  return v_flex()
    .id("tab-edit")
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
    .child(div().text_size(15).font_semibold().child("Sidebar tab"))
    .child(
      div()
        .h(34)
        .px(10)
        .flex()
        .items_center()
        .rounded(8)
        .border_1()
        .border_color(t.input)
        .bg(t.background)
        .child(Input.new(v.tabName).w_full().text_size(13).text_color(t.foreground)),
    )
    .child(
      h_flex()
        .pt(4)
        .gap(8)
        .justify_end()
        .child(button("tab-cancel", "Cancel", false, () => closeOverlay(overlay)))
        .child(button("tab-save", "Save", true, () => saveTab(v))),
    );
}
