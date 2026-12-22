# Independent score watchdog — December 22, 2026

Supabase Cron checks the public GitHub main-branch refresh-health.json heartbeat about every ten minutes, using a two-minute tick for asynchronous response collection. Heartbeat age >35 minutes is stale. Invalid timestamps, future timestamps beyond five minutes, malformed JSON, network failures, and regressing timestamps are not considered fresh. The status is shown only in DON's existing authenticated Control Room readiness RPC. A monitor sample older than 15 minutes is itself a warning. The private table and both functions are inaccessible to anon and authenticated roles.

The initial live fetch returned HTTP 200 and correctly detected a stale heartbeat. The monitor is read-only: there is no GitHub dispatch, credential, or change to scores or notifications. The existing GitHub backstop remains authoritative.

## Next phase: independent dispatch
Use a narrowly scoped GitHub fine-grained credential for Actions write, restricted to this repository. Store it only in a server-side secret store. Do not pass it through the pg_net request queue: current ordinary database-role queue read privileges warrant separate review. Prefer invoking the existing score-refresh-backstop workflow, preserving its freshness recheck, pending-run gate, and primary workflow concurrency. Add explicit request acceptance, cooldown, and last-recovery timestamps; verify with harmless dry-run and a real recovery only after credential setup. Existing monitor remains useful if the credential expires.

Rollback schedule: as database owner, unschedule arcade-independent-score-watchdog. Its private status remains available but ages into a warning.
