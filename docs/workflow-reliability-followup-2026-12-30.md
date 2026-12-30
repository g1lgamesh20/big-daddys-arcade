# Workflow reliability follow-up — December 30, 2026

## Evidence and scope

In the 31 hours after the Dec 29 patch, all 14 failed production runs failed at an iScored HTTP 403 source read (7 scoreboard, 6 automatic challenge awards, 1 inventory). The gate in the extra recovery workflows did not constrain direct dispatches: the award workflow was called at 15-minute intervals during a denial streak. The exact external dispatch caller and the provider's reason for 403 are not established. This change reduces excess requests; it does not attempt to bypass a provider's access rules.

## Source read guard

- Apply the guard inside the production scoreboard, automatic awards, and inventory workflows before their original live jobs, including workflow-dispatch, scheduled, and recovery runs. Existing locks and all original award/medal/score verification and notification behavior remain unchanged.
- Actual read job outcomes, rather than the overall green workflow conclusion, drive the shared guard and the backstops. Skipped jobs do not count as successful refreshes. After an unsuccessful real job, defer score reads for 90/180 minutes, award reads for 150/300 minutes, and inventory reads for 240/480 minutes (one/two consecutive failures). An explicit operator freshness override does not bypass cooldown. Successful-read deduplication intervals are 20/105/180 minutes, respectively; normal primary cadence is unchanged.
- A GitHub metadata problem fails closed and remains visible. No iScored credentials, endpoints, request identities, payloads, or permissions changed. A denial remains a genuine failed run; no immediate retry of permission-denied reads.
- The independent recovery workflow checks the scoreboard's real heartbeat as before, plus the shared history guard. No external dispatcher source is disabled without identification.

## Guy Night rankings

- Keep the primary 5 AM Eastern read-only workbook import. At or after 5:30 AM Eastern the independent score backstop (also invoked by Supabase) checks the published Eastern-date snapshot and existing import history. Main scoreboard completion is another trigger for the workbook-only check. Neither check downloads Excel. No read is dispatched if today's verified snapshot exists or an import is already pending.
- The importer rechecks the date and history inside its own lock before opening the authorized workbook. Allow one recovery attempt after a three-hour cooldown on the initial unsuccessful job; cap automatic attempts at two actual jobs per Eastern date. The existing complete snapshot validation and last-known-good data remain authoritative.
- Recovery checks do not change rank/level calculations, player data, trophies, notification recipients, or source link access.

## Verification

Offline tests cover cooldown/duplicate logic, no-op job history, pending jobs, date boundaries including DST, and the daily attempt limit. The PR also verifies read-only GitHub workflow-history access without contacting iScored or OneDrive. Observe real runs for 48 hours after deployment; provider 403s may still occur, and actual scheduled execution timing depends on GitHub.
