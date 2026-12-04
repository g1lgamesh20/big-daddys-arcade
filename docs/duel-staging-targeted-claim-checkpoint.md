# Duel staging event-specific claim checkpoint — 2026-12-04

Staging Supabase project `ndpqwuqphxezbrvqboyw`, schema `arcade_duel_test`. No production or OneSignal changes.

Migration `staging_duel_targeted_first_claim` added service-role-only `claim_result_outbox_for_event(event_key, worker_token, lease_seconds)`. It uses `FOR UPDATE SKIP LOCKED` to atomically claim **only** the requested event, provided it has frozen copy, a matching stable provider key, no hold, no delivery, and **zero previous attempts**. The lease range is 30–900 seconds.

In a rolled-back staging transaction, two synthetic finalized Duels were created and frozen. The worker requested the second event. Final read showed the first unclaimed (attempt_count 0) and second claimed (attempt_count 1). A duplicate request could not claim it again. Transaction rolled back.

The Python worker now calls `adapter.claim(event_key, token)` rather than `adapter.claim(token)`; fake adapter and regression test updated.

**Important:** This is first-claim only; do not interpret it as a safe retry mechanism. Existing broad claim RPC remains available in staging and still needs a deliberate retirement/restriction decision. No real Supabase adapter or push provider integration has been built. A crash after external acceptance remains an unresolved exactly-once-delivery issue. Late approvals and finalization time remain blockers.
