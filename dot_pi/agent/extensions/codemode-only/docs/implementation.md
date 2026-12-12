# Implementation

Register the boolean `--codemode-only` flag with a false default. On `session_start`, do nothing unless the flag is true. Session replacement and reload create a new extension instance with the same invocation flags.

Use Pi's exported `createCodemodeExtension({ mode: "only" })` factory to register its native tool at session start. Dynamic registration replaces the built-in tool without copying its execution, schema, rendering, discovery, or store code. This depends on Pi loading built-in extensions last and its runner choosing the first registration for each tool name. The self-check loads both extensions and verifies that the native tool wins before session start and this override wins afterward. Enable codemode while retaining the other active tools.

Wrap only `prepareLoadout`: keep the native loadout changes and hide every declaration except codemode. Since pi 1.9.0 the callable tools are in the native `codemode` system prompt section, which this extension does not change. Native only mode hides direct tools but leaves model-only tools declared, so this extra filter is needed for exactly one model-facing tool. It does not change callable tools or bypass their exposure restrictions.

The Fish `pi-code` function calls the existing `pi` function with `--codemode-only`. It retains the update-check environment and forwards all user arguments.
