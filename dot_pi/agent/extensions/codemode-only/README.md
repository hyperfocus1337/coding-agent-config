# Codemode-only launch

Start `pi-code` in Fish, or `pi --codemode-only` in any shell. Arguments such as `--continue`, `--resume`, and an initial prompt pass through unchanged. The extension must be enabled for the flag to be available.

Only `codemode` is declared to the model. Active direct tools remain callable from scripts, and deferred tools remain discoverable through `searchTools()` and `describeTool()`. Tools marked `model-only`, such as orchestration tools that prohibit nested calls, are hidden but do not become script-callable.

Normal `pi` launches are unchanged. Both launch modes share settings, credentials, extensions, and session storage. The mode lasts for the invocation, including reloads and session switches; resuming later with normal `pi` does not select it automatically.

This controls visibility, not permissions or sandboxing. Native validation, tool hooks, and execution remain in use. No settings are written. No separate profiles, runtime toggle command, or new dependencies are added.

## Checks

Run `just pi-check` to check the types and run `test/check.ts`. The check uses installed Pi to verify opt-in behavior, one declared tool, the native `codemode` system prompt section with the callable tools and their safety guidelines, unchanged call permissions, and Fish argument forwarding. It makes no model calls.
