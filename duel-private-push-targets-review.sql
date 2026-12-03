-- REVIEW ONLY: private Duel push recipient routing, staging identity only.
-- Requires base Duel, issuance, and notification worker drafts.
-- No OneSignal sends. Do not use as production Player Pass mapping.
begin;
create table if not exists public.arcade_duel_push_subscriptions(
 subscription_id text primary key check(length(subscription_id) between 8 and 200),
 user_id uuid not null references auth.users(id),
 device_kind text not null check(device_kind in ('private','shared-tablet')),
 active boolean not null default false,
 verified_at timestamptz not null default now(),
 revoked_at timestamptz
);
alter table public.arcade_duel_push_subscriptions enable row level security;
revoke all on public.arcade_duel_push_subscriptions from public,anon,authenticated;
create index if not exists arcade_duel_push_subscriptions_user_idx
 on public.arcade_duel_push_subscriptions(user_id)
 where active and revoked_at is null;

-- This RPC returns only private subscription IDs to a trusted service-role
-- worker, after checking the claimed outbox lease and current Duel status.
create or replace function public.arcade_duel_private_targets(
 p_event_key text,p_lease_token uuid
) returns table(subscription_id text)
language plpgsql security definer set search_path=''
as $$
begin
 if auth.role() is distinct from 'service_role' then
  raise exception 'service role required' using errcode='42501';
 end if;
 return query
 select s.subscription_id
 from public.arcade_duel_notification_outbox o
 join public.arcade_duels d on d.id=o.duel_id
 join public.arcade_test_player_pass_devices p
   on p.user_id=o.recipient_user_id and p.active and p.revoked_at is null
 join public.arcade_duel_push_subscriptions s
   on s.user_id=o.recipient_user_id
 where o.event_key=p_event_key and o.lease_token=p_lease_token
   and o.leased_until>=now() and o.delivered_at is null
   and d.opponent_user_id=o.recipient_user_id
   and d.status='pending' and d.response_deadline>now()
   and s.device_kind='private' and s.active and s.revoked_at is null
 group by s.subscription_id;
end;
$$;
revoke all on function public.arcade_duel_private_targets(text,uuid) from public,anon,authenticated;
grant execute on function public.arcade_duel_private_targets(text,uuid) to service_role;
commit;
-- No browser subscription enrollment RPC is provided here.
-- Production requires verified ownership proof for each OneSignal subscription.
-- Shared tablet IDs must never be registered as private.
-- Zero targets means no push; do not fall back to broadcast.
-- A service worker must recheck immediately before send and use provider idempotency.
