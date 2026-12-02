# Two-hour Give Props digest — review only

## Implemented draft
- `personal-push-props-digest.js` is a pure planner that groups eligible, pending `medal_props` outbox rows by canonical recipient handle and produces one summary per recipient.
- Rows must be after activation cutoff, have a due time at least two hours after the original reaction, and be due as of the supplied trusted clock. Duplicate source keys collapse; conflicting duplicate identities fail closed. A bounded page is required.
- Unit tests cover grouping, two recipients (DON/VJG as fictional test fixtures only), not-yet-due, already-sent, pre-activation, invalid inputs and duplicate keys.

## NOT implemented — do not enable
- Atomic reservation of all digest source rows and recipient binding, multi-worker concurrency safety, crash recovery, stable digest idempotency keys, provider send and finalization, moderation recheck, user preference gating, scheduling, and partial-failure recovery.
- The immediate notification worker intentionally excludes `medal_props`; this planner must not be wired to it as though it were a complete sender.
- Current score approval semantics and authenticated server fetch remain unresolved. No live sends or staging/production writes.

## Draft atomic database reservation
- Added review-only SQL: `personal-push-props-digest-rpc.sql` (not executed). Private digest headers and unique item membership; service-role-only claim and finish RPCs.
- Claim serializes by locking a recipient Player Pass row with `FOR UPDATE SKIP LOCKED`, then reserves all due Props for that recipient in one transaction. Oversized batches are held rather than split.
- Finish transitions reserved digest and items together. Unknown provider outcomes remain reserved, with no automatic retry.
- SQL is NOT staging integration-tested. Permissions, concurrency, crash handling, provider delivery, preference gating and moderation rechecks still require review before activation.

## SQL safety review follow-up
- All three claim queries now require `due_at >= occurred_at + interval '2 hours'` in addition to being due, so malformed early-due rows cannot enter a digest.
- Finish checks that **every** digest item transitions out of `reserved`, not merely one; any mismatch raises and rolls back the transaction.
- Added static SQL-contract tests. These tests inspect text only; they **do not** execute PostgreSQL, prove concurrency behavior or replace staging integration tests.
- Remaining concern: locking a Player Pass row serializes claims, but a concurrent event enqueue does not necessarily lock that row; a count mismatch can fail closed and require retry. No automatic provider retries should be added.

## Props pre-send decision — next draft checkpoint
- Added pure `personal-push-props-delivery-decision.js` and tests: reserved digest must have valid identity/count, current moderation and medal ownership must be independently reverified, recipient preference must be explicitly enabled, and active subscription IDs must be valid and nonempty. Feature switch defaults OFF.
- Returns stable digest identity input for future OneSignal idempotency; it **does not send**, resolve DB recipients, reserve rows or finish delivery.
- Product preference is intended to default ON at approved rollout, but missing/unknown backend preference **must not silently grant consent**. Operator-approved preference initialization and secure persistence remain to be designed.
- Next: design recipient preference schema and server-side lookups; verify provider retry semantics and worker crash recovery. SQL has not been installed or run.

## Private preference storage — draft checkpoint
- Added review-only `personal-push-preferences.sql`: private player-level toggles for Trash Talk and Props, service-role-only preference lookup; no client table grants or implicit true defaults.
- Added `personal-push-preference-resolver.js` and tests. Missing, false, malformed, or failed lookups never authorize a personal send. This is **not yet wired into a sender**.
- Product's intended default ON must be implemented through an explicit operator-approved initialization at rollout, not by treating unknown database state as consent. Player-controlled update RPC, secure auth binding, device preference UI, staging SQL verification, and OneSignal worker integration remain outstanding.

## Authenticated preference management — draft only
- Added `personal-push-preference-manage-rpc.sql`: service-role-only get/set, derives player from a unique active Player Pass device associated with verified auth user; no browser-provided player ID. Existing initialized row required for updates.
- Added undeployed `supabase/functions/player-push-preferences/index.ts`: verifies Supabase bearer token, checks origin, limits payload and allows only `get` or boolean `set` for the two personal social notification toggles.
- Static security tests added. No UI, deployment, migrations, live user preference initialization, staging integration tests or actual pushes.
- Before release: add player-facing controls, verify auth/session handling and RLS/EXECUTE privileges in staging, and determine explicit approved initial preference state.

## Player Control Panel UI — dormant draft
- Added `player-push-settings-ui.js`, an isolated neon green/pink panel with authenticated Trash Talk and two-hour Give Props toggles, refresh, safe status messages, and cleanup on unmount. Feature flag defaults OFF; it is **not imported or mounted by the live arcade page**.
- The UI uses the existing Player Pass Supabase session and the draft `player-push-preferences` Edge Function; it does not accept a player ID from the browser or modify the existing OneSignal bell/broadcast controls.
- Added static UI contract tests; browser interaction, auth-change races, accessibility, and backend round-trip require staged tests. Do not mount until the preference SQL and Edge Function are verified and rollout approved.

## Player Pass UI integration — dormant checkpoint
- `player-pass-integration.js` imports `mountPlayerPushSettings` and calls it with `PERSONAL_PUSH_SETTINGS_ENABLED = false`; it cleans up on initialization failure and normal teardown. The dormant UI performs no preference fetches and renders nothing while disabled.
- `player-pass-startup.js` continues to set `PERSONAL_PUSH_ENABLED = false`; personal push sending and automatic binding are unchanged. Existing OneSignal bell and arcade broadcasts are not modified.
- Static integration tests added. Browser-level DOM tests, authenticated staging end-to-end tests, preference initialization, consent text, moderation/medal ownership proof and digest delivery remain blockers. No production deployment or SQL execution.

## Product decision — defer user preference controls (December 2026)
- Operator chose **no notification toggles in the initial Player Control Panel**. The draft UI is retained as unmounted future work, and its Player Pass integration was removed.
- Intended initial behavior after explicit rollout approval: eligible players receive immediate verified achievement and medal Trash Talk alerts, plus batched two-hour Give Props alerts, with no per-player toggle UI. Existing broadcast notifications stay unchanged.
- **Do not remove the send-time safeguards or automatically enable the live worker.** Existing Props delivery decision still requires an explicitly initialized true backend preference. At rollout, operator must approve the notification notice and initialize eligible player preference records appropriately; unknown records still fail closed. The backend get/set draft is not needed for initial UI and is deferred.
- Feature remains OFF; no SQL applied, no staging/production deployments or pushes. Resume work on trusted source verification, moderation checks, staging integration and worker failure handling instead of the settings interface.

## December 1 — SQL finish validation checkpoint (review only)
- Both individual outbox and Props digest `finish` RPCs now reject SQL NULL status explicitly. In PostgreSQL, `NULL NOT IN (...)` is unknown, so the previous guard alone did not reject it; the explicit `IS NULL` prevents ambiguous completion state.
- Added static tests for both status guards, two-hour Props maturation, cutoff, maximum digest batch and service-role grants. No database integration, schema installation, scheduler or OneSignal calls occurred.
- Private-group simplification remains: one recipient digest approximately every two hours, no player-facing settings UI, default-on only after approved eligibility initialization; no automatic retries for uncertain provider outcomes.

## Current recipient eligibility lookup (December 1 draft)
- Added `personal-push-props-recipient.js` with five offline tests. When explicitly enabled it checks a valid reserved digest, queries the existing service-role-only `arcade_personal_push_preference` for `medal_props`, and only if true queries `arcade_personal_push_targets` for active subscription IDs.
- Missing preference, no targets, malformed subscriptions and RPC failures all block. No user settings UI or new identity store. This helper does **not** prove individual Props moderation, current medal ownership, or iScored approval; it is not wired to the sender and defaults OFF.

## Reserved-item verification checkpoint (December 1, draft)
- New service-role-only `personal-push-props-items-rpc.sql` reads the reserved outbox rows of a specific reserved digest; caller requires exact claimed count, never private-schema PostgREST access.
- New `personal-push-props-items-verifier.js` checks each source reaction event, its latest recorded state by `reaction_id`, matching score, current medal holder via Player Pass RPC, and self-Props exclusion. Missing reaction IDs, removed/replaced reactions, changed medal owners and malformed items fail closed. Five offline tests added.
- **Open source-model question:** `arcade_reaction_events.reaction_id` is nullable; rows without a stable reaction ID cannot be reverified and will be suppressed. Confirm production event_action/new_reaction values and whether latest reaction event reliably captures deletion. This is not a verified durable reaction-state API.
- No sender integration, database application or provider delivery. iScored approval semantics remain a release blocker.

## Composed pre-send gate (December 1 draft)
- `personal-push-props-pre-send.js` composes the independent reserved-item verifier, active recipient preference/subscription resolver and final digest decision. It returns a provider-ready *decision only*; it does not claim, send or finish anything, and defaults OFF.
- Five offline composition tests cover eligible digest, missing/removed reactions, missing preference, no active targets, changed owner and disabled/unverified paths. Latest-reaction identity must also match the source reaction ID, score, actor and reaction value; mismatch is suppressed.
- The `sourceVerified` argument is still an assertion from a trusted backend, **not independent proof** of iScored approval. This gate must not be wired to OneSignal until a backend can prove score source semantics and staging SQL/reaction behavior are verified. Draft worker remains intentionally blocked.

## Fresh source preflight gate (December 1, review only)
- Added `personal-push-props-source-gate.js`, composing strict full-score source URL/freshness/shape preflight, current Top-3 medal indexing, and the existing reserved-item/recipient pre-send decision. Four offline tests cover valid fixture, disabled mode, stale/unconfirmed/empty/wrong-origin sources and displaced medals.
- A trusted caller still supplies `approvalSemanticsConfirmed`; it **must not** be set true until the independent iScored pending/approved/removed verification is performed. This is draft-only pure orchestration and does not fetch, claim, send, deploy, or write to Supabase.

## Source metadata hardening
- Props source gate now explicitly copies only fetchedAt, now, sourceUrl and a strict approval boolean; untrusted metadata cannot override the currentScores payload or expected iScored origin. Added a regression test. This does not resolve the external approval-semantics blocker.
