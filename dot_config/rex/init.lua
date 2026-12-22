-- Rex config: the keys of the Herdr setup in ../herdr-app/keys.json, mapped to Rex actions.
-- A Herdr space is a Rex session, a Herdr tab is a Rex tab. Rex does not watch this file: run
-- `rex config reload` after `just chezmoi`. Action names: rex -C <client> actions.

local terminal = "com.superlogical.terminal"

local function check(result, err)
  if err ~= nil then error(err, 0) end
  return result
end

local function sessions()
  return check(rex.call("session.list")).sessions or {}
end

local function session_index(list, id)
  for i, s in ipairs(list) do
    if s.session_id == id then return i end
  end
end

-- --- Actions ---

-- Herdr "send:<text>": the bytes that Ghostty sends for the key, so terminal Doom reads the
-- same keys.
rex.action{
  name = "send_text",
  title = "Send Text to Pane",
  args = { text = "string" },
  run = function(ctx, args)
    check(rex.block.call(terminal, "write", { block_id = ctx.block_id, data = args.text }))
  end,
}

-- Herdr tab.new with argv fish -C <command>: cbx, doom, claude and pi are fish functions, and the
-- tab stays open in fish after the command stops. Typed into the default shell (fish), so the
-- command also goes into the fish history.
rex.action{
  name = "tab_run",
  title = "New Tab with Command",
  args = { command = "string" },
  run = function(ctx, args)
    local cwd
    local r = ctx.block_id and rex.block.call(terminal, "pwd", { block_id = ctx.block_id })
    -- pwd is a file:// URL after OSC 7, else a plain path that must not be percent-decoded.
    local url = r and r.pwd and r.pwd:match("^file://[^/]*(/.*)$")
    if url then
      cwd = url:gsub("%%(%x%x)", function(h) return string.char(tonumber(h, 16)) end)
    elseif r then
      cwd = r.pwd
    end
    check(rex.session.new_window{
      layout = rex.layout.block{
        flavor = "com.superlogical.terminal.shell",
        options = { cwd = cwd, initial_input = args.command .. "\n" },
      },
    })
  end,
}

-- Herdr space.select:N. Sessions in the order of session.list, the sidebar order.
rex.action{
  name = "session_goto",
  title = "Go to Session by Number",
  args = { index = "integer" },
  run = function(ctx, args)
    local s = sessions()[args.index]
    if s then rex.client.queue("session.select", { session_id = s.session_id }) end
  end,
}

-- compact-spaces.up and .down: move the session one place in the sidebar.
rex.action{
  name = "session_move",
  title = "Move Session",
  args = { by = "integer" },
  run = function(ctx, args)
    local list = sessions()
    local i = session_index(list, ctx.session_id)
    if not i or i + args.by < 1 or i + args.by > #list then return end
    -- session.move places the session before another one; nil puts it at the end.
    local before = list[args.by < 0 and i + args.by or i + args.by + 1]
    check(rex.call("session.move", {
      session_id = ctx.session_id,
      before_session_id = before and before.session_id,
    }))
  end,
}

-- compact-tabs.copy-name: copy the name of the shown tab. A tab without its own label shows the
-- terminal title, and session.view gives it the placeholder label "Window <hex>".
rex.action{
  name = "copy_tab_name",
  title = "Copy Tab Name",
  run = function(ctx)
    local view = check(rex.session.view{})
    for _, w in ipairs(view.windows or {}) do
      if w.window_id == view.active_window_id then
        local name = w.label
        if not name or name:match("^Window %x+$") then
          local t = rex.block.call(terminal, "title", { block_id = w.focused_block_id })
          name = t and t.title or name
        end
        check(rex.exec({ "pbcopy" }, { stdin = name or "" }))
        return
      end
    end
  end,
}

-- --- Tabs ---

rex.bind("cmd+shift+w", "client.tab.close")
rex.bind("shift+right", "client.tab.next")
rex.bind("shift+left", "client.tab.previous")
rex.bind("cmd+shift+,", "client.tab.move.backward")
rex.bind("cmd+shift+.", "client.tab.move.forward")
rex.bind("f2", "client.tab.rename")
rex.bind("cmd+shift+c", "copy_tab_name")

-- --- Sessions (Herdr spaces) ---

rex.bind("shift+down", "session.next")
rex.bind("shift+up", "session.previous")
rex.bind("ctrl+shift+up", "session_move", { by = -1 })
rex.bind("ctrl+shift+down", "session_move", { by = 1 })
rex.bind("shift+f2", "session.rename")
for n = 1, 9 do
  rex.bind("alt+[Digit" .. n .. "]", "session_goto", { index = n })
end

-- --- Panes and view ---

rex.bind("cmd+b", "client.sidebar.toggle")
-- focus-last.back and .tab: Rex has one pane history across tabs and sessions.
rex.bind("alt+`", "client.navigate.back")
rex.bind("cmd+`", "client.navigate.back")
-- pane-to-tab.move and .join. Rex asks for the tab to join.
rex.bind("cmd+alt+t", "pane.move_to_new_tab")
rex.bind("cmd+alt+shift+t", "pane.move_to_tab")
-- jump-attention.next: Rex opens a list of the active programs, agents included.
rex.bind("cmd+i", "pane.view_activity")

-- --- New tabs with a command ---

rex.bind("cmd+y", "tab_run", { command = "cbx claude ." })
rex.bind("cmd+shift+y", "tab_run", { command = "claude --permission-mode auto" })
rex.bind("cmd+j", "tab_run", { command = "cbx pi ." })
rex.bind("cmd+shift+j", "tab_run", { command = "pi" })
rex.bind("cmd+u", "tab_run", { command = "cbx omp ." })
rex.bind("cmd+shift+u", "tab_run", { command = "omp" })
rex.bind("cmd+s", "tab_run", { command = "cbx cd ." })
rex.bind("cmd+g", "tab_run", { command = "doom -w magit cd" })
rex.bind("cmd+e", "tab_run", { command = "doom" })

-- --- Terminal keys ---
-- The text of the keybinds in ~/.config/ghostty/config. Edit a sequence in both files.
-- cmd+left, cmd+right and cmd+backspace have no line: the Rex defaults send C-a, C-e and C-u.

rex.bind("cmd+a", "pane.select_all")
rex.bind("alt+backspace", "send_text", { text = "\27\127" })
rex.bind("alt+left", "send_text", { text = "\27[1;3D" })
rex.bind("alt+right", "send_text", { text = "\27[1;3C" })
rex.bind("cmd+x", "send_text", { text = "\27x" })
rex.bind("cmd+shift+]", "send_text", { text = "\27[1;7C" })
rex.bind("cmd+shift+[", "send_text", { text = "\27[1;7D" })
rex.bind("cmd+up", "send_text", { text = "\27[1;8A" })
rex.bind("cmd+down", "send_text", { text = "\27[1;8B" })
rex.bind("ctrl+tab", "send_text", { text = "\27[9;5u" })
rex.bind("ctrl+shift+tab", "send_text", { text = "\27[9;6u" })
-- s-k for the Doom sidebar, in place of the Rex session switcher (Go to Anything on cmd+p).
rex.bind("cmd+k", "send_text", { text = "\27[107;9u" })
