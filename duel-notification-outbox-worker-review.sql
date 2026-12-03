-- REVIEW ONLY. Requires duel-mode-staging-issuance-review.sql.
-- Claim-only outbox lease protocol. NEVER sends a push notification.
-- Call only from a trusted service-role worker; do not expose credentials to browsers.
begin;
alter table public.arcade_duel_notification_outbox
 add column if not exists lease_token uuid,
 add column if not exists leased_until timestamptz,
 add column if not exists attempts integer not null default 0,
 add column if not exists last_error text;
alter table public.arcade_duel_notification_outbox
 add constraint arcade_duel_outbox_attempts_nonnegative check(attempts>=0);

create or replace function public.arcade_duel_claim_notifications(p_batch_size integer default 10)
returns table(event_key text,duel_id uuid,recipient_user_id uuid,lease_token uuid)
language plpgsql security definer set search_path=''
as $$
begin
 if auth.role() is distinct from 'service_role' then
  raise exception 'service role required' using errcode='42501';
 end if;
 if p_batch_size is null or p_batch_size not between 1 and 50 then
  raise exception 'invalid batch size' using errcode='22023';
 end if;
 return query
 with eligible as (
  select o.event_key from public.arcade_duel_notification_outbox o
  join public.arcade_duels d on d.id=o.duel_id
  where o.delivered_at is null
    and (o.leased_until is null or o.leased_until<now())
    and o.attempts<5
    and d.status='pending'
    and d.response_deadline>now()
    and d.opponent_user_id=o.recipient_user_id
  order by o.created_at,o.event_key
  for update of o skip locked
  limit p_batch_size
 )
 update public.arcade_duel_notification_outbox o
 set lease_token=gen_random_uuid(),leased_until=now()+interval '2 minutes',
     attempts=o.attempts+1
 from eligible e where o.event_key=e.event_key
 returning o.event_key,o.duel_id,o.recipient_user_id,o.lease_token;
end;
$$;
revoke all on function public.arcade_duel_claim_notifications(integer) from public,anon,authenticated;
grant execute on function public.arcade_duel_claim_notifications(integer) to service_role;

create or replace function public.arcade_duel_ack_notification(
 p_event_key text,p_lease_token uuid,p_delivered boolean,p_error text default null
) returns boolean
language plpgsql security definer set search_path=''
as $$
begin
 if auth.role() is distinct from 'service_role' then
  raise exception 'service role required' using errcode='42501';
 end if;
 if p_delivered is null or p_event_key is null or p_lease_token is null then
  return false;
 end if;
 update public.arcade_duel_notification_outbox o
 set delivered_at=case when p_delivered then now() else null end,
     lease_token=null,leased_until=null,
     last_error=case when p_delivered then null else left(coalesce(p_error,'delivery failed'),500) end
 where o.event_key=p_event_key and o.lease_token=p_lease_token
   and o.leased_until>=now() and o.delivered_at is null;
 return found;
end;
$$;
revoke all on function public.arcade_duel_ack_notification(text,uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.arcade_duel_ack_notification(text,uuid,boolean,text) to service_role;
commit;

-- SECURITY LIMITATIONS:
-- This is a claim/ack protocol, not an operational OneSignal sender.
-- 'delivered' means provider accepted request, NOT device receipt.
-- Worker MUST use stable event_key as OneSignal idempotency key.
-- Do not send to shared-tablet subscriptions. Verify active private recipient mapping.
-- A claimed event may become invalid before delivery: recheck recipient/duel state.
-- Lease expiry can cause retries; provider idempotency is mandatory.
-- Operator fair-notice policy and issuance enablement still unresolved.
