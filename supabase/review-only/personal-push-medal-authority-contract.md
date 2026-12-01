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
