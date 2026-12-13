# Rules of the pi extension guide

The rule list of `/pi-extension-review`, from the guide and the API of pi 1.10.0. Each line has the rule in the words of its source, the source with its section, and the names of `api/<unit>.txt` that the rule applies to. A later review adds the new rules of a release, and removes the rules that the guide no longer has.

This list comes from a second read of the guide on 2026-12-13, after the review of 1.10.0. That review read the same guide in full and counted 82 rules, but it did not keep its list, so the two counts differ. A second pass on the same day gave each line a verdict for the units that it applies to.

## Loading and lifecycle

- "Do not list the host-provided packages above in `dependencies`." Source: `extensions.md`, Available Imports. Applies to: a unit with a `package.json`.
- "import them from `typebox` in new code" Source: `extensions.md`, Available Imports. Applies to: `import Type`, `import Static`, `import TSchema`.
- "Do not start background resources such as processes, sockets, file watchers, or timers from the factory." Source: `extensions.md`, Long-lived resources and shutdown. Applies to: every unit.
- "Defer background resource startup until `session_start` or the command/tool/event that needs the resource." Source: `extensions.md`, Long-lived resources and shutdown. Applies to: every unit.
- "Register an idempotent `session_shutdown` handler to close any session-scoped resources you start." Source: `extensions.md`, Long-lived resources and shutdown. Applies to: a unit that starts a timer, a process, a watcher or a socket.
- "Do cleanup work in `session_shutdown`, then reestablish any in-memory state in `session_start`." Source: `extensions.md`, session_before_switch. Applies to: `event session_start`, `event session_shutdown`.
- "Check the value after loading; in the factory, getFlag() returns the default" Source: `extensions.md`, pi.registerFlag(name, options). Applies to: `pi.getFlag`.
- "Use `CONFIG_DIR_NAME` instead of hardcoding `.pi` when constructing project-local config paths." Source: `extensions.md`, ctx.cwd. Applies to: a unit that builds a path with `.pi`.
- "Use this before reading project-local extension configuration that should only be honored for trusted projects." Source: `extensions.md`, ctx.isProjectTrusted(). Applies to: a unit that reads a project file as configuration.

## Event handlers

- "Notification handlers should not perform slow work on a streaming event." Source: `extensions.md`, Handler Composition. Applies to: `event message_update`, `event tool_execution_update`, `event provider_stream_event`.
- "Transform handlers should preserve fields they do not intentionally own" Source: `extensions.md`, Handler Composition. Applies to: `event input`, `event context`, `event context_with_system`, `event message_end`, `event tool_result`, `event before_provider_request`.
- "gate handlers should fail closed when their safety decision cannot be made" Source: `extensions.md`, Handler Composition. Applies to: `event tool_call`, `event user_bash`, `event input`, and each `session_before_` event.
- "A `project_trust` handler must return `{ trusted: "yes" | "no" | "undecided" }`." Source: `extensions.md`, project_trust. Applies to: `event project_trust`.
- "Check `ctx.hasUI` before prompting." Source: `extensions.md`, project_trust. Applies to: `event project_trust`.
- "`agent_end` is therefore not a final-idle signal; use `agent_settled` for that." Source: `extensions.md`, Lifecycle Overview. Applies to: `event agent_end`.
- "check `messageType` to skip runs started by custom messages" Source: `extensions.md`, before_agent_start. Applies to: `event before_agent_start`.
- "Prefer changing `sections`, `selectedTools`, or `promptGuidelines`" Source: `extensions.md`, before_agent_start. Applies to: `event before_agent_start`.
- "Guard continuation conditions: an unconditional `continue: true` is evaluated again after the next response and can create an endless loop." Source: `extensions.md`, turn_start / turn_end. Applies to: `event turn_end`, `event agent_before_settle`.
- "The replacement must keep the same `role`." Source: `extensions.md`, message_start / message_update / message_end. Applies to: `event message_end`.
- "Modify messages non-destructively." Source: `extensions.md`, context. Applies to: `event context`.
- "To change the prompt or the tool set durably, use" Source: `extensions.md`, context. Applies to: `event context`.
- "keep a system message at index 0" Source: `extensions.md`, context_with_system. Applies to: `event context_with_system`.
- "Treat it as read-only because mutation can affect normalization." Source: `extensions.md`, provider_stream_event. Applies to: `event provider_stream_event`.
- "Restoring a session does not fire it; read `ctx.model` in `session_start` to initialize model-dependent state." Source: `extensions.md`, model_select. Applies to: `event model_select`.

## Tool events

- "use `tool_execution_end` to observe every finalized call" Source: `extensions.md`, Lifecycle Overview. Applies to: `event tool_call`, `event tool_result`.
- "Use `isToolCallEventType` to narrow and get typed inputs." Source: `extensions.md`, tool_call. Applies to: `event tool_call`.
- "Direct narrowing via `event.toolName === "bash"` doesn't work because" Source: `types.ts`, isToolCallEventType. Applies to: `event tool_call`.
- "Mutate it in place to patch tool arguments before execution." Source: `extensions.md`, tool_call. Applies to: `event tool_call`.
- "`tool_call` is not guaranteed to see sibling tool results from that same assistant message in `ctx.sessionManager`." Source: `extensions.md`, tool_call. Applies to: `event tool_call`.
- "Replacing `content` without returning `structuredContent` drops the structured content, because it may no longer match" Source: `extensions.md`, tool_result. Applies to: `event tool_result`.
- "`content` should also replace this; replacing `content` alone drops it." Source: `types.ts`, ToolResultEvent.structuredContent. Applies to: `event tool_result`.
- "Use `ctx.signal` for nested async work inside the handler." Source: `extensions.md`, tool_result. Applies to: `event tool_result`.
- "Use this for abort-aware nested work started by extension handlers" Source: `extensions.md`, ctx.signal. Applies to: `event tool_call`, `event tool_result`, `event message_update`, `event turn_end`.
- "reuse Pi's local shell backend via `createLocalBashOperations()`" Source: `extensions.md`, Remote Execution. Applies to: `event user_bash`.

## Modes and dialogs

- "Use `ctx.mode === "tui"` to guard terminal-only features such as `custom()`, component factories, terminal input, and direct TUI rendering." Source: `extensions.md`, ctx.mode. Applies to: `ctx.ui.custom`, `ctx.ui.setWidget`, `ctx.ui.setFooter`, `ctx.ui.setHeader`, `ctx.ui.setEditorComponent`, `ctx.ui.onTerminalInput`.
- "Use this to guard dialog methods (`select`, `confirm`, `input`, `editor`) and fire-and-forget methods (`notify`, `setStatus`, `setWidget`, `setTitle`, `setEditorText`)" Source: `extensions.md`, ctx.hasUI. Applies to: `ctx.ui.select`, `ctx.ui.confirm`, `ctx.ui.input`, `ctx.ui.editor`, `ctx.ui.notify`, `ctx.ui.setStatus`, `ctx.ui.setWidget`, `ctx.ui.setTitle`, `ctx.ui.setEditorText`.
- "Pass `blockedKind` when the dialog asks for something else" Source: `extensions.md`, Program Status Kind. Applies to: `ctx.ui.select`, `ctx.ui.input`, `ctx.ui.confirm`.
- "When a component waits for an answer, pass `blocked: { kind: "question", message: "Pick a color" }`" Source: `tui.md`, Build a minimal custom screen. Applies to: `ctx.ui.custom`.
- "Finish the interaction with `done()`; do not call `handle.hide()` on an overlay created by `ctx.ui.custom()`." Source: `extensions.md`, Overlay Mode (Experimental). Applies to: `ctx.ui.custom`.
- "If another component should receive input while an overlay remains visible, explicitly release or redirect focus through the handle." Source: `tui.md`, Use custom screens and overlays. Applies to: `ctx.ui.custom`.
- "Treat each custom component instance as belonging to one interaction." Source: `tui.md`, Use custom screens and overlays. Applies to: `ctx.ui.custom`.
- "If you want colors, add them to the frame strings yourself" Source: `extensions.md`, Widgets, Status, and Footer. Applies to: `ctx.ui.setWorkingIndicator`.
- "Use `onComplete` and `onError` for follow-up actions." Source: `extensions.md`, ctx.compact(). Applies to: `ctx.compact`.

## Editor, autocomplete and models

- "Extend `CustomEditor` (not base `Editor`) to get app keybindings" Source: `extensions.md`, Custom Editor. Applies to: `ctx.ui.setEditorComponent`.
- "Call `super.handleInput(data)` for keys you don't handle" Source: `extensions.md`, Custom Editor. Applies to: `ctx.ui.setEditorComponent`.
- "Use `ctx.ui.getEditorComponent()` before `setEditorComponent()` to wrap the previously configured custom editor" Source: `extensions.md`, Custom Editor. Applies to: `ctx.ui.setEditorComponent`.
- "Forward keys your editor does not own to the base implementation, and restore the default by clearing the custom editor factory." Source: `tui.md`, Handle keyboard input and focus. Applies to: `ctx.ui.setEditorComponent`.
- "otherwise delegate to `current.getSuggestions(...)`" Source: `extensions.md`, Autocomplete Providers. Applies to: `ctx.ui.addAutocompleteProvider`.
- "delegate `applyCompletion(...)` unless you need custom insertion behavior" Source: `extensions.md`, Autocomplete Providers. Applies to: `ctx.ui.addAutocompleteProvider`.
- "Use it to populate a model picker that mirrors the built-in one instead of enumerating the whole catalogue" Source: `extensions.md`, ctx.modelRegistry / ctx.model / ctx.thinkingLevel / ctx.scopedModels. Applies to: `ctx.modelRegistry`.
- "Use these instead of `pi-ai/compat` streaming functions, which cannot see extension provider registrations." Source: `extensions.md`, Streaming model calls. Applies to: `ctx.modelRegistry`.
- "Record model usage that the session's own messages do not carry, such as a subagent that runs in its own session." Source: `extensions.md`, pi.appendUsage(record). Applies to: `ctx.modelRegistry`.

## Commands and session replacement

- "These are only available in commands because they can deadlock if called from event handlers." Source: `extensions.md`, ExtensionCommandContext. Applies to: `pi.registerCommand`.
- "treat it as sensitive extension-local data and avoid exposing it through command lists, logs, or autocomplete metadata" Source: `extensions.md`, ctx.getSystemPromptOptions(). Applies to: `ctx.getSystemPromptOptions`.
- "Use only the `ctx` passed to `withSession` for session-bound work." Source: `extensions.md`, Session replacement lifecycle and footguns. Applies to: `ctx.newSession`, `ctx.fork`, `ctx.switchSession`.
- "Only capture plain data that survives shutdown cleanly, such as strings, ids, and serialized config." Source: `extensions.md`, Session replacement lifecycle and footguns. Applies to: `ctx.newSession`, `ctx.fork`, `ctx.switchSession`.
- "Wait for the active operation to finish (for example, with `await ctx.waitForIdle()` in a command handler) and retry." Source: `extensions.md`, ctx.navigateTree(targetId, options?). Applies to: `ctx.navigateTree`.
- "For predictable behavior, treat reload as terminal for that handler (`await ctx.reload(); return;`)." Source: `extensions.md`, ctx.reload(). Applies to: `ctx.reload`.
- "Use `sourceInfo` as the canonical provenance field. Do not infer ownership from command names or from ad hoc path parsing." Source: `extensions.md`, pi.getCommands(). Applies to: `pi.getCommands`.

## Messages, entries and state

- "For durable TUI-only content that should not be sent to the LLM, use" Source: `extensions.md`, pi.sendMessage(message, options?). Applies to: `pi.sendMessage`.
- "When streaming without `deliverAs`, the message is rejected and Pi reports an extension error." Source: `extensions.md`, pi.sendUserMessage(content, options?). Applies to: `pi.sendUserMessage`.
- "Extensions with state should store it in tool result `details` for proper branching support" Source: `extensions.md`, State Management. Applies to: `pi.registerTool`.
- "Rebuild from `getBranch()`, not from every entry: abandoned branches represent alternative histories." Source: `extensions.md`, State Management. Applies to: `pi.appendEntry`, `ctx.sessionManager`.
- "/tree changes the branch" Source: `extensions.md`, State Management. Applies to: a unit that builds state from `ctx.sessionManager` in `event session_start`.
- "transformers should remain synchronous and inexpensive" Source: `extensions.md`, pi.registerMarkdownTransformer(transformer, options?). Applies to: `pi.registerMarkdownTransformer`.

## Tool definition

- "Each guideline must name the tool it refers to" Source: `extensions.md`, pi.registerTool(definition). Applies to: `pi.registerTool`.
- "Use `pi.setActiveTools()` to enable or disable tools (including dynamically added tools) at runtime." Source: `extensions.md`, pi.registerTool(definition). Applies to: `pi.registerTool`.
- "`Type.Refine()` refinements are not run. Check such constraints in `execute()`." Source: `extensions.md`, Tool parameter schemas and TypeBox. Applies to: `pi.registerTool`.
- "Custom tools should export their input type" Source: `extensions.md`, Typing custom tool input. Applies to: `pi.registerTool`.
- "Every result, including partial results passed to `onUpdate`, needs model-facing `content` and a `details` value." Source: `extensions.md`, Tool Definition. Applies to: `pi.registerTool`.
- "If a tool makes nested LLM calls, return their combined `Usage` as `usage`." Source: `extensions.md`, Tool Definition. Applies to: `pi.registerTool`.
- "To mark a tool execution as failed, throw an error from `execute`, or return a result with `isError: true`." Source: `extensions.md`, Tool Definition. Applies to: `pi.registerTool`.
- "Prefer `StringEnum` from `@earendil-works/pi-ai`." Source: `extensions.md`, Tool Definition. Applies to: `pi.registerTool`.
- "Declare `outputSchema` and return a matching `structuredContent` when the result is data." Source: `extensions.md`, Tool Definition. Applies to: `pi.registerTool`.
- "set `structuredContent`; codemode scripts then receive it instead of the text content." Source: `types.ts`, ToolDefinition.outputSchema. Applies to: `pi.registerTool`.
- "Set `executionMode: "sequential"` when a tool must not run concurrently with other calls" Source: `extensions.md`, Tool Definition. Applies to: `pi.registerTool`.
- "Use `defineTool()` to keep parameter type inference when you assign a tool definition to a variable before registering it." Source: `extensions.md`, Tool Definition. Applies to: `pi.registerTool`.
- "Keep the public schema strict. Do not add deprecated compatibility fields to `parameters` just to keep old resumed sessions working." Source: `extensions.md`, Tool Definition. Applies to: `pi.registerTool`.

## Tool files, output and exposure

- "If your custom tool accepts a path, normalize a leading @ as well." Source: `extensions.md`, Custom Tools. Applies to: `pi.registerTool`, and a handler that reads a path from `event.input`.
- "If your custom tool mutates files, use `withFileMutationQueue()`" Source: `extensions.md`, Custom Tools. Applies to: `pi.registerTool`.
- "Pass the real target file path to `withFileMutationQueue()`, not the raw user argument." Source: `extensions.md`, Custom Tools. Applies to: `pi.registerTool`.
- "Queue the entire mutation window on that target path." Source: `extensions.md`, Custom Tools. Applies to: `pi.registerTool`.
- "Your implementation must match the exact result shape" Source: `extensions.md`, Overriding Built-in Tools. Applies to: `pi.registerTool`.
- "If your override should keep those prompt instructions, define them on the override explicitly." Source: `extensions.md`, Overriding Built-in Tools. Applies to: `pi.registerTool`.
- "Tools MUST truncate their output" Source: `extensions.md`, Output Truncation. Applies to: `pi.registerTool`.
- "Always inform the LLM when output is truncated and where to find the full version" Source: `extensions.md`, Output Truncation. Applies to: `pi.registerTool`.
- "Document the truncation limits in your tool's description" Source: `extensions.md`, Output Truncation. Applies to: `pi.registerTool`.
- "Register tools with `exposure: "deferred"` to make them findable by it instead of writing your own loader" Source: `extensions.md`, Dynamic Tool Loading. Applies to: `pi.registerTool`.
- "Use it for tools that orchestrate other tools or ask the user." Source: `extensions.md`, Tool Exposure. Applies to: `pi.registerTool`.
- "Re-register a tool with `exposure: "hidden"` to withdraw it, since tools cannot be unregistered." Source: `extensions.md`, Tool Exposure. Applies to: `pi.registerTool`.
- "the orchestrating tool should present their guidelines itself" Source: `extensions.md`, Tool Exposure. Applies to: `pi.registerTool`.

## Tool rendering

- "A defined `renderCall` or `renderResult` must return a `Component`." Source: `extensions.md`, Custom Rendering. Applies to: `pi.registerTool`, `pi.registerToolRenderer`, `pi.registerMessageRenderer`, `pi.registerEntryRenderer`.
- "If a slot intentionally has no visible content, return an empty `Component` such as an empty `Container`." Source: `extensions.md`, renderResult. Applies to: `pi.registerTool`, `pi.registerToolRenderer`, `pi.registerMessageRenderer`, `pi.registerEntryRenderer`.
- "Use `context.state` for cross-slot shared state." Source: `extensions.md`, Custom Rendering. Applies to: `pi.registerTool`, `pi.registerToolRenderer`, `pi.registerMessageRenderer`, `pi.registerEntryRenderer`.
- "In renderers, use these instead of importing `keyHint()` or `keyText()` from `@earendil-works/pi-coding-agent`." Source: `extensions.md`, Keybinding Hints. Applies to: `import keyHint`, `import keyText`.
- "Use namespaced keybinding ids" Source: `extensions.md`, Keybinding Hints. Applies to: `pi.registerTool`, `pi.registerToolRenderer`, `pi.registerMessageRenderer`, `pi.registerEntryRenderer`.
- "They should use that injected manager directly instead of calling `getKeybindings()` or `setKeybindings()`." Source: `extensions.md`, Keybinding Hints. Applies to: `ctx.ui.custom`, `ctx.ui.setEditorComponent`.
- "Use `Text` with padding `(0, 0)`. The default Box handles padding." Source: `extensions.md`, Best Practices. Applies to: `pi.registerTool`, `pi.registerToolRenderer`, `pi.registerMessageRenderer`, `pi.registerEntryRenderer`.
- "Handle `isPartial` for streaming progress." Source: `extensions.md`, Best Practices. Applies to: `pi.registerTool`, `pi.registerToolRenderer`, `pi.registerMessageRenderer`, `pi.registerEntryRenderer`.
- "Support `expanded` for detail on demand." Source: `extensions.md`, Best Practices. Applies to: `pi.registerTool`, `pi.registerToolRenderer`, `pi.registerMessageRenderer`, `pi.registerEntryRenderer`.
- "Keep default view compact." Source: `extensions.md`, Best Practices. Applies to: `pi.registerTool`, `pi.registerToolRenderer`, `pi.registerMessageRenderer`, `pi.registerEntryRenderer`.
- "Read `context.args` in `renderResult` instead of copying args into `context.state`." Source: `extensions.md`, Best Practices. Applies to: `pi.registerTool`, `pi.registerToolRenderer`, `pi.registerMessageRenderer`, `pi.registerEntryRenderer`.
- "Reuse `context.lastComponent` when the same component instance can be updated in place." Source: `extensions.md`, Best Practices. Applies to: `pi.registerTool`, `pi.registerToolRenderer`, `pi.registerMessageRenderer`, `pi.registerEntryRenderer`.
- "Use `renderShell: "self"` only when the default boxed shell gets in the way." Source: `extensions.md`, Best Practices. Applies to: `pi.registerTool`, `pi.registerToolRenderer`, `pi.registerMessageRenderer`, `pi.registerEntryRenderer`.

## Providers and MCP servers

- "provider callbacks must pass it to blocking I/O" Source: `extensions.md`, pi.registerProvider(name, config). Applies to: `pi.registerProvider`.
- "Implementations must invoke `options.onPayload` before sending the provider request and use any" Source: `types.ts`, ProviderConfig.streamSimple. Applies to: `pi.registerProvider`.
- "Event data is adapter-owned and must be treated as read-only." Source: `types.ts`, ProviderConfig.streamSimple. Applies to: `pi.registerProvider`.
- "Use context.publish({ persist: entry }) when the catalog should persist across sessions." Source: `types.ts`, ProviderConfig.refreshModels. Applies to: `pi.registerProvider`.
- "Registrations are not saved: register again on every load" Source: `extensions.md`, MCP Servers. Applies to: `pi.registerMcpServer`.
- "read them with `pi.getMcpServers()` on `session_start` and handle the `mcp_servers_change` event for later changes" Source: `extensions.md`, MCP Servers. Applies to: `pi.getMcpServers`.

## Components

- "Build a custom component only when the UI needs its own rendering, keyboard or mouse input, focus, layout, or lifecycle." Source: `tui.md`, Terminal UI. Applies to: `ctx.ui.custom`, `ctx.ui.setWidget`, `ctx.ui.setFooter`, `ctx.ui.setHeader`, `ctx.ui.setEditorComponent`, and each renderer.
- "Do not create a second terminal renderer inside an extension." Source: `tui.md`, Choose an integration point. Applies to: every unit.
- "it must invalidate cached output when its state or theme-dependent content changes" Source: `tui.md`, Understand the component model. Applies to: `ctx.ui.custom`, `ctx.ui.setWidget`, `ctx.ui.setFooter`, `ctx.ui.setHeader`, `ctx.ui.setEditorComponent`, and each renderer.
- "Treat lines returned by `render()` as read-only, including `super.render()` in a subclass." Source: `tui.md`, Understand the component model. Applies to: `ctx.ui.custom`, `ctx.ui.setWidget`, `ctx.ui.setFooter`, `ctx.ui.setHeader`, `ctx.ui.setEditorComponent`, and each renderer.
- "Every rendered line must fit within the supplied width." Source: `tui.md`, Understand the component model. Applies to: `ctx.ui.custom`, `ctx.ui.setWidget`, `ctx.ui.setFooter`, `ctx.ui.setHeader`, `ctx.ui.setEditorComponent`, and each renderer.
- "Use `visibleWidth()`, `truncateToWidth()`, `sliceByColumn()`, and `wrapTextWithAnsi()` instead of implementing terminal-width handling yourself." Source: `tui.md`, Understand the component model. Applies to: `ctx.ui.custom`, `ctx.ui.setWidget`, `ctx.ui.setFooter`, `ctx.ui.setHeader`, `ctx.ui.setEditorComponent`, and each renderer.
- "reapply styles on each rendered line" Source: `tui.md`, Understand the component model. Applies to: `ctx.ui.custom`, `ctx.ui.setWidget`, `ctx.ui.setFooter`, `ctx.ui.setHeader`, `ctx.ui.setEditorComponent`, and each renderer.
- "After changing component state, invalidate the affected component and call the injected `tui.requestRender()`." Source: `tui.md`, Understand the component model. Applies to: `ctx.ui.custom`, `ctx.ui.setWidget`, `ctx.ui.setFooter`, `ctx.ui.setHeader`, `ctx.ui.setEditorComponent`, and each renderer.
- "Prefer these components over rebuilding selection, scrolling, text editing, or width handling." Source: `tui.md`, Compose built-in components. Applies to: `ctx.ui.custom`, `ctx.ui.setWidget`, `ctx.ui.setFooter`, `ctx.ui.setHeader`, `ctx.ui.setEditorComponent`, and each renderer.

## Keys, focus and themes

- "Use `matchesKey()` and `Key` for terminal keyboard input." Source: `tui.md`, Handle keyboard input and focus. Applies to: `ctx.ui.custom`, `ctx.ui.setEditorComponent`, `ctx.ui.onTerminalInput`.
- "Extension components should use the injected `KeybindingsManager` for configurable application actions." Source: `tui.md`, Handle keyboard input and focus. Applies to: `ctx.ui.custom`, `ctx.ui.setEditorComponent`.
- "A component that displays a text cursor should implement `Focusable` and place `CURSOR_MARKER` immediately before its visual cursor." Source: `tui.md`, Handle keyboard input and focus. Applies to: `ctx.ui.custom`, `ctx.ui.setWidget`, `ctx.ui.setFooter`, `ctx.ui.setHeader`, `ctx.ui.setEditorComponent`, and each renderer.
- "Containers that wrap an `Input` or `Editor` must propagate their `focused` state to that child." Source: `tui.md`, Handle keyboard input and focus. Applies to: `ctx.ui.custom`, `ctx.ui.setWidget`, `ctx.ui.setFooter`, `ctx.ui.setHeader`, `ctx.ui.setEditorComponent`, and each renderer.
- "Design every interaction with a keyboard path even when fullscreen mouse input is available." Source: `tui.md`, Handle mouse input. Applies to: `ctx.ui.custom`, `ctx.ui.setWidget`, `ctx.ui.setFooter`, `ctx.ui.setHeader`, `ctx.ui.setEditorComponent`, and each renderer.
- "Use the theme passed to the extension or component callback." Source: `tui.md`, Apply themes correctly. Applies to: `ctx.ui.custom`, `ctx.ui.setWidget`, `ctx.ui.setFooter`, `ctx.ui.setHeader`, `ctx.ui.setEditorComponent`, and each renderer.
- "compute concrete colors outside the render path when possible" Source: `tui.md`, Apply themes correctly. Applies to: `ctx.ui.custom`, `ctx.ui.setWidget`, `ctx.ui.setFooter`, `ctx.ui.setHeader`, `ctx.ui.setEditorComponent`, and each renderer.
- "Do not permanently store strings with theme colors unless `invalidate()` rebuilds them." Source: `tui.md`, Apply themes correctly. Applies to: `ctx.ui.custom`, `ctx.ui.setWidget`, `ctx.ui.setFooter`, `ctx.ui.setHeader`, `ctx.ui.setEditorComponent`, and each renderer.
- "`getMarkdownTheme()` when rendering Markdown that should match the active application theme" Source: `tui.md`, Apply themes correctly. Applies to: `ctx.ui.custom`, `ctx.ui.setWidget`, `ctx.ui.setFooter`, `ctx.ui.setHeader`, `ctx.ui.setEditorComponent`, and each renderer.
- "Cache expensive layout and highlighting work by width and content, then clear that cache from `invalidate()`." Source: `tui.md`, Keep rendering responsive. Applies to: `ctx.ui.custom`, `ctx.ui.setWidget`, `ctx.ui.setFooter`, `ctx.ui.setHeader`, `ctx.ui.setEditorComponent`, and each renderer.
- "Keep the default view compact and reveal detail through expansion or a dedicated screen." Source: `tui.md`, Keep rendering responsive. Applies to: `ctx.ui.custom`, `ctx.ui.setWidget`, `ctx.ui.setFooter`, `ctx.ui.setHeader`, `ctx.ui.setEditorComponent`, and each renderer.
- "handle partial results and reuse the previous component when it can be updated safely" Source: `tui.md`, Keep rendering responsive. Applies to: `pi.registerTool`, `pi.registerToolRenderer`, `pi.registerMessageRenderer`, `pi.registerEntryRenderer`.
