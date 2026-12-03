# Duel issuance idempotency after policy changes — staging checkpoint (2026-12-03)

Changed `duel-mode-staging-issuance-review.sql`: after validating the authenticated verified Player Pass and acquiring the per-challenger advisory transaction lock, lookup the caller's existing request key **before** mutable issuance-enabled, opponent-eligibility, and game-catalog checks. A matching existing request returns the original Duel ID with `replayed:true`; a conflicting reuse remains rejected. New requests must still satisfy all normal gates.

**Rollback-only staging PASS** on `ndpqwuqphxezbrvqboyw`: created a synthetic Duel for two verified staging Player Pass identities with an eligible test game and issuance temporarily enabled within a transaction; disabled issuance and marked game ineligible; same request key replay returned the original Duel ID; a new request key returned `issuance-disabled`. Transaction ended in `ROLLBACK`. First test attempt was blocked by temporary-table permissions under impersonated authenticated role; granted temporary SELECT in the test transaction and reran successfully.

No production code or persistent Supabase changes. Fair-notice and spam limits remain provisional and require operator approval.
