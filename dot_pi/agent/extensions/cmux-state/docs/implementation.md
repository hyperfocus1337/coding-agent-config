# Implementation

The extension writes one state value to `CMUX_PI_STATE_FILE`. It writes a temporary file with mode `0600`, then renames it over the state file. A reader therefore gets either the old complete value or the new complete value.

`agent_end` is not a final idle boundary in Pi 1.1. Retries, compaction, and queued work can continue after it. The extension uses `agent_settled` and checks `ctx.isIdle()` before publishing idle. Shutdown publishes closed; a subsequent session start, including reload, publishes idle again.

Publication errors warn once and do not stop Pi.
