# Correction and verification

Initial lint errors instruct the model to fix the errors and to run `repository.ts --changed`. Spelling findings instruct it to fix or accept each word. Missing tools, timeouts, and adapter exceptions instead produce coverage notices without requesting correction. Notices for the same unavailable tool and reason are deduplicated within a check.

Pi combines lint and type-check findings at the same boundary. It verifies after all automatic processing ends. Claude Code, Codex, and omp verify when `stop_hook_active` is true. omp does not show the final report, see [Failure behavior](failures.md). Final failures are reports only, never another automatic correction request.

Other stop hooks can cause additional stop events; the command and omp adapters remain report-only on those events. Aborted Pi activities and aborted or failed omp activities do not start verification.

A clean verification produces no extra message. A report is not a guarantee of complete coverage when tools were unavailable. In Claude Code and Codex, final coverage notices and failures are surfaced with `systemMessage`.
