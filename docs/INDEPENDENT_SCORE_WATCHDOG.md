# Independent score watchdog — December 22, 2026

Supabase Cron checks the public GitHub main-branch refresh-health.json heartbeat about every ten minutes, using a two-minute tick for asynchronous response collection. Heartbeat age >35 minutes is stale. Invalid timestamps, future timestamps beyond five minutes, malformed JSON, network failures, and regressing timestamps are not considered fresh. The status is shown only in DON's existing authenticated Control Room readiness RPC. A monitor sample older than 15 minutes is itself a warning. The private table and both functions are inaccessible to anon and authenticated roles.

The initial live fetch returned HTTP 200 and correctly detected a stale heartbeat. The monitor is read-only: there is no GitHub dispatch, credential, or change to scores or notifications. The existing GitHub backstop remains authoritative.

## Next phase: independent dispatch
Use a narrowly scoped GitHub fine-grained credential for Actions write, restricted to this repository. Store it only in a server-side secret store. Do not pass it through the pg_net request queue: current ordinary database-role queue read privileges warrant separate review. Prefer invoking the existing score-refresh-backstop workflow, preserving its freshness recheck, pending-run gate, and primary workflow concurrency. Add explicit request acceptance, cooldown, and last-recovery timestamps; verify with harmless dry-run and a real recovery only after credential setup. Existing monitor remains useful if the credential expires.

Rollback schedule: as database owner, unschedule arcade-independent-score-watchdog. Its private status remains available but ages into a warning.

## Secure recovery plumbing (December 22)
- A second independent cron job checks the private monitor state every two minutes. Disabled by default. Dispatch requires a valid stale sample within 15 minutes, heartbeat age over 45 minutes, and at least 30 minutes since the previous dispatch request.
- Only a short-lived one-use nonce goes through pg_net, never the GitHub credential. The private SHA-256 reservation must be claimed within two minutes; service-role-only RPCs atomically claim and record the result. A leaked queued nonce could at most race its already-authorized, fixed workflow request; it grants no access to GitHub or scores. The broader pg_net queue grant remains a separate security issue.
- The Edge Function reads ARCADE_WATCHDOG_GITHUB_TOKEN from its environment. It reads the current public heartbeat again, refuses invalid/regressed/future data and skips when it is fresh, then POSTs only to the existing score-refresh-backstop.yml on main. GitHub's own backup gate checks primary-run concurrency and freshness again. The token is never returned, logged, or committed.
- The read-only credential verification checks the configured active workflow; it does not prove write authorization. GitHub's 200/204 response records acceptance, not score refresh or push delivery. Unconfirmed outcomes do not retry until the cooldown.
- Operator setup: create a fine-grained token restricted to the sole arcade repository, Actions read/write (Metadata read only); set expiry, enter only into the Supabase Edge Function Secrets UI using the name above. Do not send the token in chat. Once verified, the database owner may enable the recovery switch. Renew before expiry.
- Rollback: set arcade_private.score_watchdog_recovery.enabled=false; the monitor remains active. In-flight dispatch may already have been accepted. Remove/revoke the token if retiring recovery.
