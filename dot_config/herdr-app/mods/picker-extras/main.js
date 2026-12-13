// A clone of the shipped picker (Herdr 0.1.18): tabs show the tab bar label and icon of compact-tabs.
// Go to a tab. Drops from the Terminals layout's space chip (popup, at: "top"). Spaces with
// something that needs you come first, quiet spaces (no agent running)
// fold into "earlier". Type to filter, ↑/↓ and Enter to go, ctrl+d to close
// a tab, Esc to leave. Last rows: new work (a tab here, a space on this
// computer or on each connected machine).
// With the sidebar tabs of compact-spaces on, each sidebar tab has a row that opens and closes its
// spaces, the shown tab first. Only the row of the shown tab starts open, or all rows with the
// Picker opens all tabs switch of the layout; ctrl+t opens or closes the others. rows.js makes
// the tab and space rows.

import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { agents, spaces, terminals, run, hc, theme, settings, props, closeOverlay, shared, setShared, layoutOptions, checking } from "herdr";
import { label, leadOf, programOf } from "./label.js";
import { tabs, tabOf, tabsOn } from "./tabs.js";
import { listRows, selfCheck } from "./rows.js";

const MARK = { ansi6: "#22a99a", ansi3: "#e3814f", ansi4: "#5b8def", ansi5: "#8b7cf6", ansi2: "#3fae6a", ansi1: "#d9649a" };

// Space colors, kept by space id in shared "space.colors": a theme
// color name ("ansi6") or a picked #rrggbb. A space seen without one gets
// the theme color fewest spaces use, once; every mod does the same in the
// same order, so they agree, and adding or renaming spaces moves nothing.
const PROJECT_COLORS = ["ansi6", "ansi3", "ansi4", "ansi5", "ansi2", "ansi1"];
function spaceColors() {
  const ids = new Set(spaces().map((p) => p.id));
  const kept = Object.fromEntries(Object.entries(shared("space.colors") ?? {}).filter(([id]) => ids.has(id)));
  let changed = Object.keys(kept).length !== Object.keys(shared("space.colors") ?? {}).length;
  for (const p of spaces()) {
    if (kept[p.id] || p.name === "~") continue;
    const uses = (c) => Object.values(kept).filter((v) => v === c).length;
    kept[p.id] = PROJECT_COLORS.reduce((best, c) => (uses(c) < uses(best) ? c : best));
    changed = true;
  }
  if (changed) setShared("space.colors", kept);
  return kept;
}
function spaceColor(t, p) {
  if (p.name === "~") return t.dim;
  const c = spaceColors()[p.id] ?? PROJECT_COLORS[0];
  return c.startsWith("#") ? c : (MARK[c] ?? t[c]);
}

// Keep the whole leading emoji in the avatar (same rule in spaces and picker).
// Newer pictographs such as 🖥 may be drawn as emoji without VS16. A trailing
// selector, modifier or joiner can signal that we matched only part of a glyph.
const EMOJI = /^(?:[#*0-9]\uFE0F?\u20E3|\p{Regional_Indicator}{2}|(?:\p{Emoji_Presentation}|(?=[\u{1F000}-\u{1FFFF}])\p{Extended_Pictographic}|\p{Extended_Pictographic}(?=\uFE0F)|\p{Emoji_Modifier_Base}(?=\p{Emoji_Modifier}))\uFE0F?[\p{Emoji_Modifier}\u{E0020}-\u{E007F}]*(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*)(?![\p{Grapheme_Extend}\p{Emoji_Modifier}\u200D])/u;
function spaceAvatar(name) {
  return EMOJI.exec(name)?.[0] ?? ([...name][0]?.toUpperCase() ?? "?");
}

export default class Picker extends View {
  init(_props, cx) {
    if (checking()) selfCheck();
    this.filter = "";
    this.input = InputState.new({ placeholder: "Go to a tab, space or agent…" });
    this.input.on("change", (_e, cx) => {
      this.filter = this.input.value();
      this.at = Math.max(0, this.rows().filter(r => r.kind !== "head").findIndex(r => r.kind === "ctx"));
      cx.notify();
    });
    this.input.on("submit", (_e, cx) => this.go(this.rows().filter(r => r.kind !== "head")[this.at], cx));
    this.input.focus();
    cx.timer.after(600, () => this.input.focus());
    this.at = null;
    this.scroll = 0;
    this.showEarlier = false;
    // The sidebar tabs whose row is open: the shown one, or all of them with the Picker opens all
    // tabs switch of the layout.
    const st = tabs();
    this.openTabs = new Set(layoutOptions().picker_all_tabs === true ? st.list.map((x) => x.id) : [st.active]);
    this.machines = [];
    this.handle = cx.focus_handle();
    cx.spawn(async (cx) => {
      try {
        const r = await hc(["machine", "ls", "--json"]);
        if (r.code === 0) this.machines = (JSON.parse(r.stdout).machines ?? []).filter((m) => m.state === "connected" && !m.temporary).map((m) => m.name);
      } catch {}
      cx.notify();
    });
  }

  close() {
    closeOverlay(props().overlay);
  }

  rows() {
    const f = this.filter.toLowerCase();
    const all = agents();
    const live = terminals().filter((x) => x.state === "live");
    const teamOf = (addrs) => {
      let n = 0;
      const walk = (a) => live.filter((x) => x.parent === a).forEach((k) => (n++, walk(k.address)));
      addrs.forEach(walk);
      return n;
    };
    const groups = spaces().map((w) => {
      const ctxs = w.tabs
        .map((ctx) => {
          const mine = all.filter((a) => a.tab === ctx.id);
          const lead = leadOf(ctx.id);
          return { w, ctx, name: label(ctx, lead), program: programOf(lead), mine, team: teamOf(mine.map((a) => a.address)) };
        })
        .filter((c) => !f || [w.name, c.name, ...c.mine.map((a) => a.program?.name ?? "")].join(" ").toLowerCase().includes(f));
      return { w, ctxs };
    });
    // The sidebar tabs of compact-spaces; off, every space counts as in the shown tab.
    const st = tabsOn() ? tabs() : null;
    const at = (id) => (st ? st.list.findIndex((x) => x.id === id) : 0);
    const out = listRows(groups, {
      tabAt: (w) => at(st && tabOf(st, w.id)),
      shownAt: at(st?.active),
      tabs: st?.list ?? [],
      open: this.openTabs,
      // The Fold quiet spaces switch of the layout; off, the quiet spaces show after the busy ones.
      fold: layoutOptions().picker_fold_quiet !== false,
      showEarlier: this.showEarlier,
      filtered: !!f,
    });
    out.push({ kind: "new" });
    out.push({ kind: "space", machine: null });
    for (const m of this.machines) out.push({ kind: "space", machine: m });
    return out;
  }

  go(r, cx) {
    if (!r) return;
    if (r.kind === "earlier" || r.kind === "tab") {
      this.at = this.rows().filter(x => x.kind !== "head").findIndex(x => x.kind === r.kind && x.id === r.id);
      if (r.kind === "earlier") this.showEarlier = !this.showEarlier;
      else if (!this.openTabs.delete(r.id)) this.openTabs.add(r.id);
      this.input.focus();
      cx.notify();
      return;
    }
    this.close();
    if (r.kind === "ctx") run("tab.select", { id: r.ctx.id });
    else if (r.kind === "new") run("tab.new");
    else if (r.kind === "space") run("space.new", { machine: r.machine ?? "" });
  }

  // ctrl+t: open the rows of all sidebar tabs; with all of them open, close those of the other tabs.
  toggleTabs(tabRows) {
    const st = tabs();
    if (tabRows.some((r) => !r.open)) st.list.forEach((x) => this.openTabs.add(x.id));
    else this.openTabs = new Set([st.active]);
  }

  glyph(t, st, program) {
    // The Agent spinners switch of the layout; off, a working tab gets a dot as done does.
    if (st === "working" && layoutOptions().agent_spinners !== false) return svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(t.working).spin(900);
    // A tab with no status shows its program icon, as the tab bar does.
    if (!st && program?.icon) return (program.tint ? svg(program.icon).text_color(program.hue ?? t.muted) : image(program.icon)).size(12).flex_none();
    return div().w(12).flex_none().text_color(t[st] ?? t.dim).child(st === "idle" ? "○" : st ? "●" : "·");
  }

  render() {
    const t = theme();
    const rows = this.rows();
    const pickable = rows.filter((r) => r.kind !== "head");
    // Opens on where you are, else on the first tab of a space, not on the row of a sidebar tab.
    if (this.at === null) {
      const here = pickable.findIndex((r) => r.kind === "ctx" && r.w.active && r.ctx.active);
      this.at = Math.max(0, here >= 0 ? here : pickable.findIndex((r) => r.kind === "ctx"));
    }
    this.at = Math.min(this.at, pickable.length - 1);
    const sel = pickable[this.at];
    // One continuous strip: each row (and the group title before it) at a fixed
    // y. Scrolling moves the strip only as far as it takes to keep the selected
    // row in view, so the arrows can't run the selection off the list.
    const H = { head: 29, earlier: 35, tab: 35, new: 36, ctx: 32, space: 32 };
    const tops = [];
    let y = 0;
    rows.forEach((r) => { tops.push(y); y += H[r.kind] ?? 32; });
    const total = y;
    // The Picker height choice of the layout: the most the list takes. "full" stops at the popup,
    // which mod.json keeps at 0.8 of the window height.
    const opt = layoutOptions().picker_height;
    const cap = opt === "full" ? Infinity : Number(opt) || 320;
    const height = Math.min(cap, this.listHeight ?? cap);
    const fixed = total > height;
    const maxScroll = Math.max(0, total - height);
    this.scroll = Math.max(0, Math.min(this.scroll, maxScroll));
    const si = rows.indexOf(sel);
    if (si >= 0) {
      if (tops[si] < this.scroll) this.scroll = tops[si];
      if (tops[si] + (H[sel.kind] ?? 32) > this.scroll + height) this.scroll = tops[si] + (H[sel.kind] ?? 32) - height;
    }
    const place = (el, i) =>
      fixed
        ? el.absolute().left(0).right(0).top(tops[i] - this.scroll).bottom(height - (tops[i] + (H[rows[i].kind] ?? 32) - this.scroll))
        : el;
    const visible = (i) => !fixed || (tops[i] + (H[rows[i].kind] ?? 32) > this.scroll && tops[i] < this.scroll + height);

    // The rows of the sidebar tabs, for ctrl+t and its hint beside Esc.
    const tabRows = rows.filter((r) => r.kind === "tab");
    const row = (r) => {
      if (r.kind === "head") {
        // The Space marks choice of the layout: a colour dot, or the leading emoji, in place of the letter
        // square; with "none", no mark.
        const marks = layoutOptions().space_marks;
        const dot = marks === "color";
        const emoji = dot && EMOJI.exec(r.w.name)?.[0];
        const name = emoji ? r.w.name.slice(emoji.length).trimStart() : r.w.name;
        return h_flex()
          .px(10)
          .pt(10)
          .pb(3)
          .gap(8)
          .items_center()
          .text_size(11)
          .font_semibold()
          .text_color(t.dim)
          .when(marks !== "none", (el) => el.child(dot
            ? h_flex().size(18).items_center().justify_center().child(emoji ? div().text_size(13).child(emoji) : div().size(9).rounded(3).bg(spaceColor(t, r.w)))
            : h_flex().size(18).rounded(5).bg(spaceColor(t, r.w)).items_center().justify_center().text_size(10.5).font_bold().text_color("#ffffff").child(spaceAvatar(r.w.name))))
          .child(name);
      }
      if (r.kind === "earlier" || r.kind === "tab") {
        const open = r.kind === "earlier" ? this.showEarlier : r.open;
        const count = `${r.count} ${r.kind === "earlier" ? "quiet " : ""}space${r.count > 1 ? "s" : ""} ${open ? "▴" : "▾"}`;
        return h_flex()
          .id(r.kind === "earlier" ? "pk-earlier" : `pk-tab-${r.id}`)
          .mt(6)
          .px(10)
          .py(6)
          .gap(6)
          .border_t(1)
          .border_color(t.border)
          .text_size(12)
          .text_color(t.dim)
          .cursor_pointer()
          .when(r === sel, (el) => el.bg(t.hover).text_color(t.foreground))
          .hover((s) => s.bg(t.hover).text_color(t.foreground))
          .on_click((_e, cx) => this.go(r, cx))
          .when(r.kind === "tab", (el) => el.child(div().font_semibold().text_color(t.muted).child(r.name)))
          .child(div().flex_1().child(r.kind === "earlier" ? `earlier: ${count}` : count));
      }
      const on = r === sel;
      if (r.kind === "new" || r.kind === "space") {
        const label = r.kind === "new" ? "new tab" : r.machine ? `new space on ${r.machine}` : "new space";
        return h_flex()
          .id(r.kind === "new" ? "pk-new" : `pk-space-${r.machine ?? "here"}`)
          .mx(4)
          .when(r.kind === "new", (el) => el.mt(4))
          .px(10)
          .h(32)
          .items_center()
          .rounded(7)
          .gap(8)
          .text_color(t.muted)
          .cursor_pointer()
          .when(on, (el) => el.bg(t.hover))
          .hover((s) => s.bg(t.hover))
          .on_click(() => this.go(r))
          .child(div().w(12).child("+"))
          .child(label);
      }
      const who = r.mine.map((a) => a.program?.name ?? "agent").join(" · ");
      const here = r.w.active && r.ctx.active;
      return h_flex()
        .id(`pk-${r.ctx.id}`)
        .mx(4)
        .px(10)
.h(32)
        .rounded(7)
        .gap(10)
        .items_center()
        .cursor_pointer()
        .when(on, (el) => el.bg(t.hover))
        .hover((s) => s.bg(t.hover))
        .on_click(() => this.go(r))
        .child(this.glyph(t, r.ctx.status, r.program))
        .child(div().flex_1().truncate().text_color(t.foreground).when(here, (d) => d.font_semibold()).child(r.name))
        .when(r.ctx.status === "blocked", (el) => el.child(div().text_size(11).text_color(t.blocked).child("needs you")))
        .when(r.ctx.status === "done", (el) => el.child(div().text_size(11).text_color(t.done).child("finished")))
        .child(div().text_size(11).text_color(t.dim).child(who + (r.team ? `  +${r.team}` : "")));
    };

    return v_flex()
      .id("picker")
      .track_focus(this.handle)
      .w_full()
      .min_h(0)
      .p(18)
      .gap(10)
      .bg(t.popover)
      .text_size(13)
      .on_key_down((e, cx) => {
        const k = e.key;
        if (k === "escape") return this.close();
        if (k === "down") this.at = (this.at + 1) % pickable.length;
        else if (k === "up") this.at = (this.at + pickable.length - 1) % pickable.length;
        else if (k === "d" && e.modifiers.control) {
          if (sel?.kind === "ctx") {
            this.close();
            run("tab.close", { id: sel.ctx.id });
          }
        } else if (k === "t" && e.modifiers.control && tabRows.length) this.toggleTabs(tabRows);
        else return;
        cx.stop_propagation();
        cx.notify();
      })
      .child(h_flex().items_center().child(div().flex_1().text_size(15).font_semibold().text_color(t.foreground).child("Go to…")).when(tabRows.length > 0, (el) => el.child(div().id("picker-tabs").px(6).py(2).rounded(5).text_size(11).text_color(t.dim).cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground)).on_click((_e, cx) => { this.toggleTabs(tabRows); this.input.focus(); cx.notify(); }).child(tabRows.some((r) => !r.open) ? "ctrl+t all tabs" : "ctrl+t shown tab only"))).child(div().id("picker-esc").px(6).py(2).rounded(5).text_size(11).text_color(t.dim).cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground)).on_click(() => this.close()).child("Esc")))
      .child(
        h_flex().h(36).flex_none().px(10).gap(8).items_center().rounded(9).border_1().border_color(t.accent).bg(t.background)
          .child(svg("mods/workspace-chrome/search.svg").size(15).text_color(t.dim))
          .child(Input.new(this.input).flex_1().h_full().text_size(12.8).text_color(t.foreground)),
      )
      .child(
        v_flex()
          .id("pk-list")
          .on_size_change((size, cx) => {
            this.listHeight = size.height / settings().zoom;
            cx.notify();
          })
          .h(Math.min(cap, total))
          .min_h(0)
          .mb(6)
          .when(fixed, (el) =>
            el.overflow_hidden().on_scroll_wheel((e, cx) => {
              this.scroll = Math.max(0, Math.min(this.scroll - e.delta.y, maxScroll));
              // The selection follows the wheel, so the next frame doesn't scroll back to it.
              while (this.at < pickable.length - 1 && tops[rows.indexOf(pickable[this.at])] < this.scroll) this.at++;
              while (this.at > 0 && tops[rows.indexOf(pickable[this.at])] + (H[pickable[this.at].kind] ?? 32) > this.scroll + height) this.at--;
              cx.notify();
            }))
          .children(rows.map((r, i) => (visible(i) ? place(row(r), i) : null)).filter(Boolean)),
      );
  }
}
