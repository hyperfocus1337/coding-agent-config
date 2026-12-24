# Failure behavior

The hook fails closed. A missing dcg binary, execution error, invalid JSON, or a run longer than 5 s blocks the command. An explicit hook toggle still skips the check.

Each adapter sets `DCG_FAIL_CLOSED=1`. Without it, dcg allows a hook payload that is not JSON or is larger than 256 KiB, its `max_hook_input_bytes` default.

dcg does not verify a command of more than 64 KiB, or a check that takes longer than its own limit of 1 s. It then answers `ask`, or `deny` for Codex and for the Claude Code modes `dontAsk` and `bypassPermissions` (tested with dcg 0.18.1). Claude Code shows an `ask` as a prompt at the first run. pi, omp, and Freehand block the command with the message "dcg could not check the command".

- **Claude Code:** the command handler sets `onFailure: "block"`, which requires Claude Code 2.1.295 or later. This also blocks if the wrapper cannot start or reaches the outer 10 s timeout.
- **Claude Code and Codex:** [`guard.sh`](../../guard.sh) uses Node to run dcg with a 5 s timeout and converts nonzero exits and execution failures to blocking exit 2. It preserves valid dcg output, including JSON denials and approval codes, and blocks on a response with another shape. Node must be on `PATH`; a missing Node blocks too. The outer hook timeout is 10 s so the wrapper can report its internal timeout first.
- **Codex:** the command handler sets `onFailure: "block"`, which requires Codex 0.173.0 or later. This also blocks if the wrapper cannot start or reaches the outer 10 s timeout (tested with Codex 0.177.4). The key has no effect while Codex does not trust the entry: the hook does not run, and the command is not checked. See [Codex trust](install.md#codex-trust).
- **pi and omp:** [`core.ts`](../../core.ts) blocks on a hook JSON `permissionDecision: "deny"`, exit 1, execution failures, timeouts, and invalid responses. Exit 0 with empty output, `{}`, or an explicit allow passes.
- **Freehand:** [`freehand.ts`](../../freehand.ts) uses `core.ts` as pi does, and exits 2 on a denial, on a failure, and on an event that it cannot read. Freehand blocks on each nonzero exit, on a hook that cannot start, and on its 10 s hook timeout. A missing Node blocks too.
