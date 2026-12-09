// The sidebar tabs above the spaces and agents lists, the tab menu and the name dialog. The menu
// and the dialog are copies of this mod in an overlay, as for folders. compact-agents has a chezmoi
// copy of this file and calls tabBar without the drop targets.
import { div } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { spaces, openOverlay, closeOverlay, props } from "herdr";
import { tabs, tabsOn, tabOf, selectTab, moveToTab, setTab, removeTab } from "./tabs.js";

const MOD = "compact-spaces";
const URGENT = ["blocked", "done"];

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

// The tabs in the middle of a list header, over the full sidebar width, so they line up in both
// lists. The header must be relative(); top and bottom: its vertical padding. v: the spaces list,
// which takes a dragged space or folder on a tab; null in the agents list.
export function tabBar(v, t, top = 0, bottom = 0) {
  if (!tabsOn()) return [];
  return [
    h_flex()
      .absolute()
      .left(0)
      .right(0)
      .top(top)
      .bottom(bottom)
      .gap(2)
      .items_center()
      .justify_center()
      .text_size(11.5)
      .text_color(t.dim)
      .children(tabStrip(v, t)),
  ];
}

function tabStrip(v, t) {
  const s = tabs();
  const sp = spaces();
  const dragging = v && (v.pressed !== null || v.moving);
  return s.list.map((x) => {
    const on = x.id === s.active;
    // A tab that does not show says when a space in it needs you.
    const alert = on
      ? null
      : URGENT.find((st) => sp.some((w) => w.status === st && tabOf(s, w.id) === x.id));
    const target = dragging && v.overTab === x.id;
    return h_flex()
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
      .when(Boolean(v), (el) =>
        el
          .on_mouse_move((_e, cx) => {
            if ((v.pressed !== null || v.moving) && v.overTab !== x.id) {
              v.overTab = x.id;
              v.over = null;
              cx.notify();
            }
          })
          .on_mouse_up("left", (_e, cx) => {
            if (v.pressed !== null) moveToTab([v.pressed], x.id);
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
        openOverlay({ mod: MOD, kind: "popup", width: 180, height: 130, props: { tabMenu: x.id } }),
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

const newTab = () =>
  openOverlay({
    mod: MOD,
    kind: "dialog",
    width: 360,
    props: { tabEdit: `t${Date.now().toString(36)}` },
  });

function menuView(v, t) {
  const { id, overlay } = v.tabMenu;
  const item = (key, label, action) =>
    div()
      .id(key)
      .h(30)
      .px(10)
      .flex()
      .items_center()
      .rounded(6)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_click(() => {
        closeOverlay(overlay);
        action();
      })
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
      item("tab-rename", "Rename tab…", () =>
        openOverlay({ mod: MOD, kind: "dialog", width: 360, props: { tabEdit: id } }),
      ),
    )
    .child(item("tab-new", "New tab…", newTab))
    .when(tabs().list.length > 1, (el) =>
      el.child(item("tab-delete", "Delete tab", () => removeTab(id))),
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
