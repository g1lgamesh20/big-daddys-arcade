# iScored approval semantics — release blocker (review only)

## What repository code establishes
- `tools/update_legends.py` reads `https://www.iScored.info/api/G1LGAMESH/getAllScores` and treats the returned `scores` as ranking input. It does not inspect an explicit approval flag.
- The fixed-endpoint reader validates transport/structure, **not** the moderation state of individual scores.
- Neither a URL, timestamp, current Top-3 rank, nor a caller-provided `approvalSemanticsConfirmed:true` proves that unapproved scores are excluded.

## Operator verification required BEFORE any staging personal delivery
1. Use a **controlled test score** on a test game/account with an operator-approved plan. Record the numeric score ID privately and the exact API response behavior while the submission is pending. Do not publish the photo, player code, credentials or private IDs in this PR.
2. Approve that same score in iScored, re-query the same API endpoint and verify the score ID appears only after approval. Repeat with a rejected/removed test submission, if supported, to establish disappearance semantics.
3. Check whether the API has pagination, caching, hidden-score behavior, or limits. A partial feed cannot establish current Top-3 ownership. Document observed response headers and timing without secrets.
4. Compare tie handling and per-player best-score ranking against iScored's actual current leaderboard for several games. Explicitly verify that score IDs remain stable across approval and editing.
5. Obtain documentation or operator evidence that these behaviors apply to the production G1LGAMESH feed. A single observation alone is not a durable API contract; retain a regression check and fail closed on unexplained changes.
6. Only after independent confirmation may a trusted backend set `approvalSemanticsConfirmed:true`. Never expose this switch to browser callers.
7. In staging, replay synthetic comment/reaction fixtures against approved, pending, removed and displaced medals; verify no notifications or cursor advances on uncertain source data.

## Implementation gates still OFF
- `personal-push-iscored-fetch.js` is an isolated server-only draft. No scheduler or backend integration invokes it.
- `personal-push-social-processor.js` still accepts caller assertions; it is not a complete authority boundary.
- Delivery must recheck comment moderation, medal ownership, active recipient binding, and explicitly initialized eligibility before sending.
- No SQL execution, staging installation, production deployment, real score submission or OneSignal delivery is authorized by this document.
