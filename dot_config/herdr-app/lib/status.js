// The status mark of an agent: a spinner or a dot for working, a ! or "Needs you" for blocked, a
// ring for idle, a dot for done. A space shows the mark of its most urgent agent; null draws
// nothing, at the width of a dot.
import { div, svg } from "gpui-kit";
import { layoutOptions } from "herdr";

// compact: a ! for blocked where a header already says "Needs you".
export function statusMark(t, status, compact = false) {
  const color = t[status] ?? t.dim;
  // The Agent spinners switch of the layout; off, a working agent gets a dot as done does.
  if (status === "working" && layoutOptions().agent_spinners === false)
    return div().size(7).mx(3).flex_none().rounded(4).bg(t.working);
  if (status === "working")
    return svg("mods/workspace-chrome/spinner.svg")
      .size(12)
      .mx(1)
      .flex_none()
      .text_color(t.working)
      .spin(900);
  if (status === "blocked" && compact)
    return div()
      .size(14)
      .flex_none()
      .rounded(4)
      .bg(t.blocked + "26")
      .text_size(10.5)
      .font_bold()
      .text_color(t.blocked)
      .flex()
      .items_center()
      .justify_center()
      .child("!");
  if (status === "blocked")
    return div()
      .flex_none()
      .px(6)
      .h(18)
      .rounded(5)
      .bg(t.blocked + "26")
      .text_size(10.5)
      .font_semibold()
      .text_color(t.blocked)
      .flex()
      .items_center()
      .child("Needs you");
  // Idle: a ring; done: a dot.
  if (status === "idle")
    return div()
      .size(7)
      .mx(3)
      .flex_none()
      .rounded(4)
      .border(1.5)
      .border_color(t.idle ?? t.dim);
  return div()
    .size(7)
    .mx(3)
    .flex_none()
    .rounded(4)
    .bg(status === "done" ? color : t.dim + "00");
}
