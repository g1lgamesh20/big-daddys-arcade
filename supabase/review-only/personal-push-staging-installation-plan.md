# Personal Push — Staging-only Installation Order (REVIEW ONLY)

**Status:** plan only. Do not execute SQL, deploy functions, configure push credentials, or send notifications without explicit operator approval. Production is out of scope.

## Preflight (read-only)
1. Confirm Supabase project ID is `ndpqwuqphxezbrvqboyw`, not production `jrqzwlowxofnyqpmjgkg`.
2. Verify `auth.users`, `public.arcade_comments`, `pgcrypto`/`gen_random_uuid()` availability, `arcade_private` schema status, and role privileges.
3. Inspect `public.arcade_comments` shape and `arcade_reaction_events` absence; do not overwrite existing objects.
4. Obtain operator approval for **staging-only** schema changes before executing any migration.

**Read-only preflight result (2026-12-01):** staging has `auth.users`, `public.arcade_comments`, the `arcade_private` schema, and `pg_catalog.gen_random_uuid()`; `public.arcade_reaction_events` is absent. These checks do not authorize writes.

## Schema installation (order matters)
1. `personal-push-staging-foundation.sql`: creates private Player Pass players/devices and staging reaction events, without inserting identities. **Review its CREATE IF NOT EXISTS behavior and any pre-existing table/sequence before execution.**
2. `player-push-subscriptions.sql`: depends on private Player Pass devices.
3. `personal-push-outbox.sql`: depends on private Player Pass players.
4. `personal-push-ingestion-cursors.sql`: private cursor storage and service-only CAS RPC.
5. `personal-push-bind-rpc.sql`: depends on Player Pass devices and subscriptions.
6. `personal-push-targets-rpc.sql`: depends on Player Pass devices, players and subscriptions.
7. `personal-push-enqueue-rpc.sql`: installs **v2** enqueue; depends on Player Pass players and outbox.
8. `personal-push-worker-rpc.sql`: depends on outbox.
9. `personal-push-staging-verification.sql`: read-only presence, RLS and role checks; require every expected object and no browser-role access.

## Synthetic test fixtures (separate approval)
- Create **disposable staging Auth users** through the supported Supabase Auth admin flow, not direct `auth.users` inserts.
- Create synthetic Player Pass handles `TESTDON` and `TESTPOD` in staging only; bind disposable staging Auth IDs to their devices.
- Create fictional medal score IDs and comments/reactions in staging only, ensuring they cannot be confused with real iScored score IDs.
- Test event ownership with a **signed/trusted fixture snapshot**, not live medals JSON and not client claims.
- Do not copy production codes, real player profiles, OneSignal subscription IDs, or secrets.

## Cursor activation
- After fixture creation, seed `comments` and `reactions` cursor rows from each source's current `max(id)` (coalesce to 0), recording the same approved activation timestamp.
- **Do not seed at zero if the table already contains history.**
- Use one coordinator at a time; compare-and-swap protects concurrent cursor changes but does not by itself prevent overlapping enqueue attempts.

## Verification gates
1. Run read-only schema/role checks.
2. Run no-send collector and queue tests with synthetic data; verify owner vs actor, hidden comments, self events, stale events, mismatched score IDs and exact-payload duplicates.
3. Simulate a crash between queue insertion and checkpoint; replay must return `duplicate` and advance once.
4. Simulate invalid queue recipient/payload; must return `rejected` and hold cursor.
5. Confirm immediate worker **never claims** `medal_props`; two-hour digest sender is not yet implemented.
6. Verify no real OneSignal credentials or live device IDs are used.
7. Only after separate operator approval: DON-only live push test, using a deliberately limited subscription and explicit feature activation.

## Known blockers before any staging activation
- **No scheduled trusted backend** yet reads durable cursor rows, authenticates the medals source and runs the processor.
- The medals snapshot currently covers only a limited recent alert history, not a complete authoritative current-medal registry. Resolve ownership provenance before notifying players.
- The source collector filters hidden comments when reading, but changes to moderation state after enqueue need an explicit cancellation policy.
- Two-hour Give Props digest is not implemented; do not enable Props sending.
- Verified achievement-unlock source integration is not implemented.
- Reserved push recovery, OneSignal response handling and idempotency require additional review.
- Staging migration SQL and privileges need review; the plan is not permission to install.
