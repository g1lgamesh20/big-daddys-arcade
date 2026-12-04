# Duel Mode — streamlined finish plan (2026-12-04)

## Decision
**Extend the existing live Duel system; do not replace it.** Freeze new standalone notification infrastructure work until the existing deployed server functions and data model have been inventoried.

## Confirmed from main branch source
- `duel-mode-policy.js` already defines Thursday midnight Eastern score cutoff, acceptance cutoff three hours earlier, and **Friday 9:00 AM Eastern** result-announcement target.
- `duel-supabase-adapter.js` already references Player Pass authorization, `arcade_duel_create`, `arcade_duel_respond`, `arcade_duel_my_pending`, eligible opponents/games, private invitation push, and **`duel-public-announcement-push`** for issued/accepted/declined events.
- **Caution:** these files contain `REVIEW ONLY` / `DRAFT, NOT LOADED` headers. Source presence alone does **not** prove they are currently mounted in the live PWA. Verify production runtime wiring and deployed Supabase functions before assuming reuse is safe.
- Phase 2 branch adds deterministic Roast Roulette copy, score outcome preview, and staging-only result outbox, worker, and no-send tests. No live result delivery was activated by these changes.

## What to reuse
1. Production Player Pass identity and opponent/game eligibility (do not build another login or identity mapping).
2. Existing accepted Duel lifecycle and Eastern deadlines.
3. Existing iScored approved score ingestion/timestamps; confirm actual API and evidence mappings.
4. Existing Duel push endpoints and their actual deduplication mechanisms **after inspecting deployed function code**.
5. Existing Friday 9 AM announcement policy, not a newly invented schedule.

## Minimum missing vertical slice
1. Read **one** accepted Duel using the established production schema, but test against staging fixtures only.
2. Reconcile approved scores by iScored submission timestamp (on-time scores remain eligible even if approved later).
3. Resolve winner/tie or hold unresolved missing scores for operator/approval review.
4. Produce one deterministic Roast Roulette result message.
5. Route result through the **existing** announcement mechanism if its server implementation can safely support results; otherwise add the smallest possible result-specific extension.
6. Prove no duplicate public notification on retries, ambiguous timeouts, and concurrent workers.
7. Run end-to-end staging and seek explicit approval before enabling production result announcements.

## Stop doing
- No parallel Duel tables or second Player Pass integration in production.
- No additional staging worker layers unless a specific gap in the deployed functions requires them.
- No live Ghost/Chicken judgment without reconciled approval evidence and confirmed policy.
- No real OneSignal test sends or production mutations without explicit authorization.

## Immediate next checkpoint
Inspect **deployed** Duel server functions, existing score evidence workflow, and runtime JS entrypoints. Create a concrete reuse/gap matrix and implement only the missing result path. If deployed function source is unavailable, record the gap and ask for access rather than guessing.
