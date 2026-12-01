# Personalized notifications — zero-extra-steps Player Pass plan

Status: DRAFT / NOT DEPLOYED. Operator approved this user experience on 2026-12-01.

## Non-negotiable experience
- Player Pass is activated **once** with the existing operator-issued code.
- Returning players are recognized from their existing Supabase session.
- Enabling general notifications is the only browser permission interaction.
- No second verification code, no confirmation push, no additional account registration.
- Guests continue receiving general arcade broadcasts with no Player Pass.
- Personal achievement pushes require a verified, active Player Pass.
- No welcome push or historical trophy replay on enrollment.

## Current architecture
- Production OneSignal app handles existing broadcasts. Preserve its SDK initialization, bell, worker and app-wide settings.
- Supabase private Player Pass device records establish authenticated player identity.
- OneSignal Web SDK exposes PushSubscription.id to the current browser.
- A future server-side registry can associate that ID with the authenticated active device. Only the backend may derive player_id; client-provided initials are ignored.
- At send time, server checks active device and subscription opt-in/revocation before selecting recipients.
- Never use unverified OneSignal external_id login for personal targeting on the guest-enabled app.

## Security issue to resolve before enabling automatic binding
The OneSignal subscription ID is a bearer-like identifier, **not cryptographic proof of possession**. A malicious authenticated player who learns another subscription ID could submit it. We must not claim the existing Player Pass code alone proves ownership of a OneSignal subscription. Investigate whether OneSignal's API offers a server-verifiable possession signal that needs **no user interaction**, or whether an isolated verified personal-notification app can coexist with the guest broadcast app on iOS/Android PWAs. Until then, draft binder must fail closed and personal sends must remain disabled.

## OneSignal documentation verification — December 1, 2026
The current official identity-verification guide explicitly states:
- Enabling strict verification prevents anonymous web visitors from registering a usable push subscription before authenticated OneSignal login.
- With verification disabled, knowledge of an External ID can allow impersonation.
- Logging out with verification enabled disables the device's push subscription.
Therefore **do not enable the toggle on our existing broadcast OneSignal app**. The existing Player Pass authentication is necessary but not, by itself, OneSignal subscription ownership proof.

Potential no-extra-step approaches to investigate:
A. **Separate verified personal-push channel** — technically isolates guest broadcasts from strict identity verification, but requires checking OneSignal's multiple-app/site-origin restrictions, service-worker scope, iOS home-screen PWA push behavior, and whether a second browser permission/subscription would be needed. Do not assume this is feasible or invisible.
B. **Server-owned subscription binding** — no extra browser prompt, but cannot be trusted until a documented provider-attested proof or equivalent automatic ownership evidence is found. Subscription ID is not a secret.
C. **Server-delivered personal messages inside the signed-in PWA** — authenticated in-app notifications can work without a second OneSignal identity; however, they are not background push notifications and must not be represented as such.

Decision gate: choose a design only after demonstrating automatic ownership and guest compatibility. Until then keep the binder disabled and do not send personal pushes.

Sources:
- https://documentation.onesignal.com/docs/en/identity-verification
- https://documentation.onesignal.com/docs/en/web-sdk-reference

## Automatic binding threat model and required safeguards
- **Client impersonation:** A valid Player Pass session does not attest that a supplied OneSignal subscription ID belongs to that device. Treat the ID as untrusted until provider-backed ownership can be established.
- **Guest protection:** Do not enable OneSignal identity verification globally on the existing broadcast app or call OneSignal.login for security-sensitive targeting without enforcement.
- **Account switching:** Old bindings must be invalidated when the previous Player Pass is revoked or the device changes account; logout alone is not proof of device revocation. No personal pushes may be sent to stale bindings.
- **Opt-out:** PushSubscription.optedIn can change independently of Player Pass. The sender must check current subscription eligibility, not rely on enrollment-time state.
- **Device loss:** Operator revocation must immediately exclude associated subscriptions at send time.
- **Concurrency:** Only a verified server-side binding transaction may assign a subscription. Prevent reassignment between players without explicit ownership evidence.
- **Delivery privacy:** Never send personal achievements to broad OneSignal segments or tags that public clients can modify.
- **SDK behavior:** Verify OneSignal SDK's iOS PWA and Android subscription identity lifecycle before enabling the draft module.

## Rollout checklist
1. Confirm guest broadcast, Medal Club and Arcade News delivery remain unchanged.
2. Verify DON's and POD's existing Player Pass sessions restore normally.
3. Validate subscription ID change and logout/device revocation lifecycle.
4. Implement and test invisible, server-verifiable subscription association without a second code.
5. Verify a second account cannot claim another account's subscription.
6. Test opt-out, account switching, Android and iPhone PWA behavior.
7. Test DON-only personal notification; then POD; then opt-in rollout.
8. Do not send historical trophy events.

## Implementation status
- Private subscription registry: review-only SQL.
- Binding endpoint: intentionally fail-closed (501).
- No second-code schema or identity JWT issuer retained.
- No production schema changes, deployments or pushes.

## December 1 resumed implementation — operator-approved risk acceptance
- Operator accepts authenticated Player Pass plus browser-reported OneSignal subscription ID as adequate for this private ~15-player arcade. This is **not cryptographic subscription ownership proof**; residual cross-device misbinding risk remains.
- Draft `player-push-bind` now supports authenticated `bind` and device-scoped `unbind`, verifies exactly one active Player Pass device, refuses a subscription already associated with a different device, and never trusts client-supplied player initials.
- **Still not deployed:** the private registry SQL has not been applied; the browser auto-bind module is not loaded; there is no active personal notification dispatcher. Do not merge this PR as a finished notification feature.
- Before rollout: enforce subscription replacement/opt-out and revoked-device exclusion at send time; wire client lifecycle; implement idempotent event routing and test without real pushes first.
- Notifications planned: new verified achievement immediate; medal Trash Talk immediate; Give Props ~2-hour batch; no self-notifications, no historical replays; existing broadcasts unchanged.

## December 1 — staged delivery groundwork
- Added `personal-push-event-policy.js` and tests for immediate achievement/medal Trash Talk and two-hour Props grouping.
- Added review-only `personal-push-outbox.sql` with per-recipient event idempotency, due times and statuses. **Not applied**.
- Added `personal-push-delivery-gate.js` and tests excluding revoked devices/subscriptions and historical events. Tests are committed but not yet executed.
- **Blocking integration issue:** private schema PostgREST accessibility must be verified. The current binding Edge Function uses `db.schema('arcade_private')`, which will fail if that schema is not exposed through the Supabase Data API. Do not expose private tables to browser roles just to make this work. Use a tightly controlled server-only database path or privileged RPC with explicit EXECUTE grants and tests.
- **Blocking lifecycle issue:** account switches and opt-outs that occur after a session is lost need server-side revocation/expiry behavior. Client-side best-effort unbind is insufficient.
- **Not built:** authenticated server-side event ingestion from verified awards/iScored ownership, durable reservation/retry, actual OneSignal delivery, scheduling, or DON-only live test. The rollout flag remains OFF.

## December 1 — private-schema access design update
- Added `supabase/review-only/personal-push-bind-rpc.sql`: `public.arcade_personal_push_bind` runs as SECURITY DEFINER with empty search_path, revokes PUBLIC/anon/authenticated EXECUTE, and grants only service_role. It checks active Player Pass devices and performs subscription replacement in a transaction.
- Updated the Edge Function to validate the user's bearer token, then invoke this service-role-only RPC. This avoids accessing unexposed `arcade_private` via PostgREST and does not grant browser access to private tables.
- Added a conditional UPSERT to prevent concurrent cross-device subscription reactivation.
- **Not verified/deployed:** RPC SQL must be executed on a staging database with both private registry and function, test role permissions, confirm revocation, and check SQL against actual PostgreSQL version before any production rollout.
- **Still required:** actual OneSignal sender, durable event ingestion, test execution, DON-only live push, and explicit activation approval.

## December 1 — sender hardening
- Worker now uses a deterministic UUID derived from recipient ID and event key for OneSignal idempotency rather than a fresh random UUID on each send attempt.
- Worker checks RPC finish results instead of silently treating failed completion as success.
- Added `personal-push-staging-verification.sql` for read-only schema, RLS and RPC permission checks after staging installation.
- **Do not enable:** current sender processes only immediate achievement and medal Trash Talk rows. Give Props batching, verified score-owner event ingestion, scheduler configuration, real provider response verification, and end-to-end tests are outstanding.
- Current dry-run mode only reports disabled; it does not simulate delivery or inspect pending rows. Never claim a dry-run delivery test passed from that response.

## December 1 — trusted social event bridge and CI
- Added `personal-push-social-bridge.js` to map confirmed Supabase comments/reaction event columns to the verified event policy, join by exact score ID against the trusted latest-100 medal snapshot, suppress unknown/ambiguous/self/hidden/stale events, and deduplicate by event key.
- Added `tests/personal-push-social-bridge.test.mjs` and `.github/workflows/personal-push-tests.yml`. The workflow runs Node's pure tests only, without secrets or notification delivery.
- Workflow run check immediately after commit returned **no runs**; tests are NOT reported as passing.
- **Blockers:** connect to actual trusted data-fetch job, resolve player handles privately and insert idempotent outbox rows, obtain authoritative ownership for medals outside the last 100, and implement Props digest before activation.

## December 1 — private outbox enqueue milestone
- GitHub Actions run 46730362975 reports `Personal Push Draft Tests` completed successfully. This is pure-code CI, not end-to-end provider delivery.
- Read-only production check confirmed 15 Player Pass players and 15 distinct normalized iScored handles (no handles disclosed).
- Added review-only `personal-push-enqueue-rpc.sql`: service-role-only enqueue, unique handle resolution, activation cutoff, URL restrictions, event deduplication, and no reactivation of sent rows.
- Added enqueue RPC to the staging privilege verification script.
- **Not deployed:** SQL requires staging installation and security review; no OneSignal messages have been sent.

## December 1 — outbox bridge adapter
- Added `personal-push-outbox-adapter.js` with strict mapping of verified event records to `arcade_personal_push_enqueue` RPC parameters. It defaults to disabled, validates cutoff and local links, deduplicates a batch, and treats SQL conflict/no-match as no insertion.
- Added `tests/personal-push-outbox-adapter.test.mjs` covering mapping, invalid events, default OFF, duplicate suppression and database failures.
- The new test commit did not yet have a GitHub Actions run at the time of checking; do not claim these new tests passed.
- **Still not wired:** a trusted server scheduler fetching live iScored and Supabase events, staging SQL installation, full older-medal ownership, verified award event feed, Props digest delivery, and DON-only live test.

## December 1 — server event cursor collector
- GitHub Actions run 46737328969 completed successfully for the previous outbox adapter checkpoint.
- Added `personal-push-social-collector.js`: disabled-by-default read-only paginated access to `arcade_comments` and `arcade_reaction_events` using monotonic ID cursors; no writes, provider calls, or browser code.
- Added `tests/personal-push-social-collector.test.mjs` with fake Supabase client; CI result not yet confirmed for this new test.
- Fixed an escaped newline in `personal-push-staging-verification.sql`.
- Before enabling collection, store durable cursors privately, seed at activation, and commit cursor progress only after successful enqueue; add safe recovery for partial batches and ensure a hidden comment cannot be queued.
- Still no deployed functions, staging schema installation, or production changes.

## December 1 — durable ingestion cursor checkpoint
- Previous collector checkpoint GitHub Actions run 46737756123 passed.
- Added review-only `personal-push-ingestion-cursors.sql` with private per-stream monotonic cursors and service-role-only compare-and-swap advancement RPC.
- Added `personal-push-cursor-checkpoint.js` and `tests/personal-push-cursor-checkpoint.test.mjs` for disabled-by-default cursor advancement and conflict handling.
- Staging verification now checks cursor table, RLS and advance RPC privileges.
- New cursor tests have not yet returned a GitHub Actions result. No database SQL applied.
- Must seed cursors at activation from current MAX(id), and only advance after complete successful enqueue. Partial failures require replay-safe retry.

## December 1 — integrated social ingestion processor
- Previous durable cursor tests passed in GitHub Actions run 46737952808.
- Added `personal-push-social-processor.js` combining bounded read, trusted medal lookup, service-role outbox enqueue and compare-and-swap cursor checkpoint. OFF by default.
- Added `tests/personal-push-social-processor.test.mjs` for queue-before-cursor ordering, queue rejection, and untrusted source suppression. New CI result pending.
- **Important unresolved behavior:** existing `enqueueVerifiedPersonalPushEvents` returns `rejected` for legitimate duplicate rows; processor currently halts on any rejection. This is safe but can stall replay after a checkpoint failure. Must distinguish duplicate idempotent no-ops from invalid recipient/schema rejects before staging activation.
- Processor must only be called from trusted backend after source authentication and after durable cursors are seeded; it is not yet scheduled or deployed.

## December 1 — duplicate replay fix
- Previous integration workflow CI passed (GitHub Actions run 46738544553).
- Versioned private enqueue RPC to `arcade_personal_push_enqueue_v2` returning `inserted`, `duplicate`, or `rejected`. A duplicate is acknowledged only when the original immutable payload matches exactly for the same event key and resolved Player Pass recipient; mismatched payloads remain rejected.
- Outbox adapter counts duplicate acknowledgments separately from genuine rejections. Social processor may now checkpoint an already-enqueued replay without generating a second queue row, while refusing a conflicting or unknown recipient.
- Updated unit/integration tests and staging privilege checks; CI for these changes not yet confirmed.
- SQL remains review-only. No staging or production schema changes or notification sends.

## December 1 — duplicate replay CI correction
- GitHub Actions run 46739065459 failed: 36/38 tests passed. The two integration tests still mocked the old RPC name `arcade_personal_push_enqueue` after the versioned `arcade_personal_push_enqueue_v2` change.
- Updated the integration test mock and expected call sequence to the versioned name in commit e492927292c9655710bcfe4e1ff58dacc1e695bb.
- Await the next CI run; do not mark this correction passing until the workflow succeeds.
- No Supabase migration or push delivery performed.

## December 1 — staging read-only audit
- GitHub Actions run 46739316445 completed successfully after correcting the v2 enqueue test mock.
- Read-only staging audit (project ndpqwuqphxezbrvqboyw): `public.arcade_comments` exists, but `public.arcade_reaction_events`, `arcade_private.player_pass_players`, `arcade_private.player_pass_devices`, `arcade_private.player_push_subscriptions`, `arcade_private.personal_push_outbox`, `arcade_private.personal_push_ingestion_cursors` and `public.arcade_personal_push_enqueue_v2` are absent.
- Staging requires an isolated Player Pass/social schema foundation with synthetic users before installing review-only personal push SQL. Do not copy production credentials or real subscriptions.
- No SQL writes performed; staging and production unchanged.

## December 1 — staging foundation draft
- Inspected production Player Pass player/device and social reaction column definitions and actual Player Pass constraints using read-only SQL. Device auth_user_id references auth.users(id), so no fabricated auth identities or production credential copies.
- Added review-only `personal-push-staging-foundation.sql` for missing private Player Pass structures and reaction event table, with RLS and browser-role revocations; includes commented synthetic player seed example.
- Confirmed existing staging `public.arcade_comments` has the collector-required fields; also has extra nullable `owner_hash`, which does not affect collector reads.
- No SQL applied. Need review staging grants, schema migration order, actual auth user provisioning and integration with remaining push SQL before staging approval.
