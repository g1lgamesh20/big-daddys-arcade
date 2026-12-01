# Current Medal Ownership — Verification Contract (REVIEW ONLY)

The latest 100 `medals.json.alerts` entries are historical medal announcements, **not** an authoritative current Top-3 registry. A trusted GitHub download establishes artifact provenance but does not prove that a score still holds a medal.

## Mandatory before any personal social notification
1. Resolve each social event's numeric `score_id` against a **current, authoritative, admin-approved iScored score/ranking feed** at processing time.
2. Confirm score exists, has been verified/approved, belongs to exactly one canonical Player Pass handle, and currently holds rank 1, 2 or 3 for its game.
3. Reject missing/ambiguous ownership, unapproved scores, removed medals, source errors, stale snapshots and score-ID mismatches; never fall back to recent alerts.
4. Verify the actor is not the medal owner, comment is not hidden, event is after activation cutoff and has not already been queued.
5. Only a trusted server-side verifier may set `authoritativeMedalOwnership:true`. This flag is an interim fail-closed gate, **not proof** by itself. Do not enable it based on the `medals.json` artifact alone.
6. Consider moderation changes between event preparation and delivery: recheck visibility before sending or suppress the queued item.
7. Record source timestamp/version and provenance in backend audit logs without exposing tokens or private player identifiers.

## Implementation checkpoint
- `personal-push-social-processor.js` now requires both `trustedSource:true` and `authoritativeMedalOwnership:true` when enabled.
- The latter must remain false until a real server-side authoritative verifier is implemented and tested; current callers must not simply hardcode true.
- Tests exercise the explicit gate with mock trusted fixtures. Mock fixtures do not establish production source authority.
- No real push sending, staging installation or production changes are authorized by this contract.

## Existing iScored pipeline discovery (December 1)
- `tools/update_legends.py` already reads `https://www.iScored.info/api/G1LGAMESH/getAllScores` (overridable via `ISCORED_READ_URL`). Its `raw['scores']` processing selects the best score per player per game, then assigns competition ranks with ties.
- `medals.json` is explicitly a latest-100 historical alert feed; `legends.json.champions` contains only rank-one records. Neither is a complete current Top-3 authority.
- Added pure `personal-push-current-medals.js` and offline tests for deriving current best-score Top-3 ownership from the **full** iScored score response, including displaced medals and ties. It does not fetch the API, verify transport provenance, confirm approval semantics or integrate into the processor yet.
- The existing score refresh treats rows in the read API as usable approved score data, but **approval semantics require explicit confirmation** before real personal sends. The new index's `verified:true` is conditional on caller-provided trusted-source status and is not independent proof of admin approval.
- Do not set `authoritativeMedalOwnership:true` in production based on this pure index alone. A trusted server-side fetch, completeness/freshness checks, approval contract and per-event resolution remain required.

## December 1 follow-up — draft preflight
- Added `personal-push-score-source-preflight.js` and offline tests to reject stale/future fetches, wrong HTTPS origin/path, missing or empty feeds, invalid rows and duplicate score IDs.
- **This validator is not wired into the processor yet.** Its `approvalSemanticsConfirmed` parameter must not be set true until an independent review establishes that the API excludes unapproved submissions. The caller also must establish that the payload actually came from the specified HTTPS source; a URL string is not cryptographic proof.
- User reports that second player **VJG successfully signed in** via Player Pass. This is a user-reported sign-in milestone, not verification of push binding or delivery; do not copy any credentials or subscription identifiers.

## December 1 processor wiring checkpoint
- `personal-push-social-processor.js` now invokes `validateCurrentScoreSource` **before** collecting any social events. Failed freshness, source URL, structural or approval-contract preflight throws without reading social tables, enqueuing or advancing cursors.
- Added processor regression tests for stale feed and unconfirmed approval semantics. CI confirmation pending for the newest commit.
- Test fixtures set `approvalSemanticsConfirmed:true` only to exercise downstream code. **No real trusted fetch implementation or independent approval confirmation exists yet.** A caller-provided flag or source URL must not be treated as proof; feature remains OFF.

## December 1 source-substitution regression
- Fixed preflight argument order in `personal-push-social-processor.js`: `scoreSource.payload` can no longer replace the actual `currentScores` argument. Regression test supplies a forged valid metadata payload alongside an empty actual feed and requires rejection before any database access.
- This closes a metadata-substitution path only. Caller-supplied `trustedSource`, `authoritativeMedalOwnership`, `approvalSemanticsConfirmed`, source URL and timestamps are **not independent provenance**. Do not enable processing until the backend fetch and iScored approval contract are verified.
- The SQL Props digest uses bigint identity `digest_id`; the pure Props delivery decision's positive integer check matches that SQL for JavaScript-safe values. A future sender must reject unsafe bigint conversion rather than silently rounding.

## Fixed-endpoint server-side iScored reader — draft
- Added `personal-push-iscored-fetch.js`, a disabled-by-default, dependency-injected server-only reader of the fixed HTTPS `getAllScores` URL. It requests no redirects, checks the final URL, HTTP 200, JSON content type, bounded streamed bytes and current-score structure before returning the payload.
- Seven offline tests cover disabled mode, approval gate, fixed endpoint, redirected response, wrong content type, empty feed and oversized stream. Tests use mock fetch responses; **no live iScored request is made**.
- The `approvalSemanticsConfirmed` argument remains an explicit external prerequisite, **not independent proof**. The module is not wired to the processor or deployed. Verify the API's admin-approval semantics, then implement server-owned provenance and moderation rechecks before any live delivery.

## Approval evidence checkpoint
- Added `personal-push-iscored-approval-verification.md` describing controlled pending/approved/rejected-score API comparisons, completeness/caching checks, tie verification and staging fixtures. No real scores or API calls were changed.
- Current repository behavior does **not** independently prove that iScored excludes pending submissions. The backend approval gate remains OFF until the evidence is collected and reviewed.
- Hardened the deferred preference-management SQL against NULL `p_action` and `p_kind` (SQL three-valued logic) with a static regression test. No migration applied.

## Send-time moderation and medal verification draft
- Added `personal-push-social-send-check.js` and six offline tests. It accepts only reserved medal Trash Talk events, requires exact comment/score/event-key identity, explicitly visible and not-deleted comment state, independently reverified current medal ownership, correct recipient Player Pass UUID, and no self-comment. Uncertain state fails closed.
- The existing policy's event-key prefix is `medal-trash-talk:comment:` (hyphens), verified against `personal-push-event-policy.js` and matched in the gate.
- **Not wired to the OneSignal worker.** The current worker still lacks a fresh DB moderation lookup and a trusted iScored authority lookup at send time. The gate's `moderationChecked` and `medalChecked` booleans are caller assertions, not independent evidence; never hardcode them true for production.
- The worker's provider outcome and recovery behavior remains under review. Do not deploy or send until server-owned lookups and tests are in place.

## Send-time comment moderation source adapter
- Added `personal-push-comment-moderation.js` and six offline tests. A server-owned Supabase client fetches `public.arcade_comments` by exact numeric comment ID, selecting only `id,score_id,player_initials,is_hidden`.
- The existing schema has `is_hidden` but no `is_deleted` field in the collector contract. The adapter derives `is_deleted:false` **only when a matching row exists**; missing/deleted rows yield null, and database errors or unknown `is_hidden` values fail closed.
- No direct browser access or OneSignal sending. The worker still requires authoritative current medal ownership and verified Player Pass recipient resolution before this adapter may be integrated.

## Send-time current medal recipient resolver — draft
- Added `personal-push-medal-recipient.js` and six offline tests. It resolves the score ID against the current medal index, then requires exactly one Player Pass row whose canonical handle and UUID match the reserved notification recipient. Missing/displaced medals and changed/ambiguous owners fail closed.
- This is a **pure draft adapter** dependent on an independently verified fresh score snapshot; `sourceVerified:true` is still only a caller assertion. It is not wired to the sender.
- The adapter currently uses `db.schema("arcade_private").from("player_pass_players")`; **Supabase PostgREST private-schema exposure has not been verified**. Do not expose `arcade_private` merely to make this work. Before staging, prefer a service-role-only security-definer RPC that returns the exact owner mapping, or another privileged backend database connection, and test permissions.
- The existing worker still lacks a complete send-time moderation and recipient recheck and must remain disabled.

## Small private-group implementation decision
- Keep the existing operator-issued Player Pass and iScored handle as the sole player identity. Do not add player-facing verification flows, user preference switches, or new sign-in screens for the initial rollout.
- Reuse current `arcade_comments.is_hidden`, current iScored Top-3 ranking, and Player Pass handle-to-UUID mapping. Avoid a separate persistent medal ownership registry.
- Retain only practical delivery safeguards: no wrong recipient, self-alert, hidden/deleted comment, displaced medal, historical replay, or duplicate send. Unknown source or provider outcomes fail closed rather than automatically retrying.
- The draft recipient resolver's UUID pattern was corrected after four CI failures; tests must pass before continuing. The private-schema access question remains open; a single service-role-only lookup is preferred over exposing private tables.

## Restricted medal-owner RPC checkpoint
- Added review-only `personal-push-medal-owner-rpc.sql`: one service-role-only `arcade_personal_push_medal_owner(text)` returning up to two exact handle matches, with no browser grant. This replaces the draft direct private-schema PostgREST query.
- `personal-push-medal-recipient.js` now uses `db.rpc` to match the current medal's canonical handle and reserved recipient UUID. No separate identity system or user-facing controls are needed for this private group.
- SQL is not applied, the sender remains disconnected, and source approval verification is unresolved. Static tests are not database permission or staging integration tests.

## Combined send-time verifier (draft-only)
- `personal-push-medal-comment-verifier.js` composes current comment moderation, restricted Player Pass medal owner resolution and the pure social send gate. It never sends or writes and defaults OFF. Six offline tests cover valid, hidden/deleted, displaced, self-comment, mismatched and database-error cases.
- `personal-push-worker-rpc.sql` draft claim now returns `score_id` and `status` and rejects null activation cutoff. PostgreSQL cannot silently replace a function with a changed return type; any existing installation would require an explicitly reviewed migration, not an automatic apply.
- **Still blocked:** iScored admin-approved feed semantics have not been independently confirmed. `sourceVerified` is a caller assertion, not proof. The verifier is not wired to the OneSignal worker. No live sends, SQL or staging changes were performed.

## Provider outcome review (draft-only)
- Added `personal-push-provider-outcome.js` and five offline tests: confirmed provider acceptance requires successful HTTP plus parsed, valid provider notification ID; transport failure, malformed/missing confirmation, HTTP 408/429/5xx are **uncertain**; other HTTP 4xx are rejected.
- All failed/uncertain outcomes have `retry:false`. This matches the existing worker's conservative no-auto-retry behavior and avoids duplicates in the private group. The classifier is not wired into the sender and does not establish delivery to a handset.
- A future operator-only inspection/reconciliation procedure may examine uncertain outcomes; never automatically replay them. No deployment, provider calls or database writes were performed.

## Accidental-activation guard
- The draft `supabase/functions/personal-push-worker/index.ts` now returns HTTP 503 **before claiming any outbox item or contacting OneSignal**, even if the existing send-enabled environment flag is accidentally set. This is an intentional temporary unconditional barrier, not a completed sender.
- `tests/personal-push-worker-safety-contract.test.mjs` statically checks the barrier ordering, claim score/status fields and restricted medal-owner RPC. These checks do not exercise a deployed Edge Function or PostgreSQL.
- Remove this barrier only in a separately reviewed implementation that actually revalidates verified scores, comment moderation, medal owner, recipient eligibility and uncertain provider outcomes. Keep all existing broadcasts separate.
