# Implementation

The extension writes each value to a temporary file with mode `0600`, then renames it over the real file. A reader therefore gets either the old complete value or the new complete value. The launcher reads the files with `docker exec` every 5 seconds, so a state that lasts less than 5 seconds can go unseen.

`agent_end` is not a final idle boundary in Pi 1.1. Retries, compaction, and queued work can continue after it. The extension uses `agent_settled` and checks `ctx.isIdle()` before it publishes idle.

The session id is published at the first prompt, because a new session has nothing to resume before it. Pi writes its session file only after the first reply, so the launcher also checks that `~/.pi/agent/sessions/*/*_<id>.jsonl` exists before it keeps the id. A resumed or forked session already has messages, so `session_start` publishes its id at once. After `/new`, the old id stays in the launcher until the next prompt.

Shutdown removes both files, also on a reload, and the next `session_start` writes the state again. The mark must contain only hexadecimal digits and hyphens, so it cannot name a path outside the directory. Publication errors warn once and do not stop Pi.
