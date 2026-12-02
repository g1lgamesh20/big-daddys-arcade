-- REVIEW ONLY. Read-only operational report; no sends, claims, retries or mutations.
-- Use only from a trusted operator SQL session, never expose as a browser RPC.
-- Never auto-reset reserved or failed rows: provider acceptance may be unknown.
select status,kind,count(*)::bigint as event_count,
  count(*) filter (where status='reserved' and reserved_at < now()-interval '15 minutes')::bigint as stale_reservations,
  count(*) filter (where status='failed' and last_error ilike '%uncertain%')::bigint as uncertain_failures
from arcade_private.personal_push_outbox
group by status,kind order by status,kind;

-- Recovery procedure:
-- 1. Leave delivery disabled; do not requeue a reserved or failed event.
-- 2. Investigate provider outcome using its stable event idempotency key and
--    provider audit logs, without exposing recipient handles or credentials.
-- 3. If accepted, reconcile the event as sent with documented provider ID;
--    if definitely not sent, request explicit operator approval before retry.
-- 4. If outcome cannot be proven, retain the held event; never blind-retry.
-- 5. Verify target subscription remains active and preferences permit sending.
-- No automated recovery function is provided in this draft.
