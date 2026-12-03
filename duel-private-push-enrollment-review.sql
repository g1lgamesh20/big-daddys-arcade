-- DRAFT ONLY: safe subscription enrollment REQUEST, not automatic activation.
-- Requires duel-private-push-targets-review.sql and staging Player Pass devices.
-- Client cannot choose user_id, device_kind, or active status.
-- Trusted operator/service must independently verify OneSignal subscription ownership
-- and shared-tablet classification before adding an ACTIVE private mapping.
begin;
create table if not exists public.arcade_duel_push_enrollment_requests(
 id uuid primary key default gen_random_uuid(),
 requester_user_id uuid not null references auth.users(id),
 subscription_id text not null check(length(subscription_id) between 8 and 200),
 requested_at timestamptz not null default now(),
 status text not null default 'pending'
   check(status in ('pending','approved','rejected')),
 reviewed_at timestamptz,
 unique(requester_user_id,subscription_id)
);
-- Prevent competing pending ownership requests for one OneSignal subscription.
create unique index if not exists arcade_duel_push_pending_subscription_uq
 on public.arcade_duel_push_enrollment_requests(subscription_id)
 where status='pending';
alter table public.arcade_duel_push_enrollment_requests enable row level security;
revoke all on public.arcade_duel_push_enrollment_requests from public,anon,authenticated;

create or replace function public.arcade_duel_request_private_push(p_subscription_id text)
returns boolean language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid();
begin
 if auth.role() is distinct from 'authenticated' or v_actor is null then
  raise exception 'verified player authentication required' using errcode='42501';
 end if;
 if p_subscription_id is null or length(p_subscription_id) not between 8 and 200
    or p_subscription_id !~ '^[A-Za-z0-9_-]+$' then
  return false;
 end if;
 if not exists (
  select 1 from public.arcade_test_player_pass_devices p
  where p.user_id=v_actor and p.active and p.revoked_at is null
 ) then return false; end if;
 -- Serialize submissions for the same ID, including cross-account requests.
 perform pg_advisory_xact_lock(hashtextextended('duel-push:'||p_subscription_id,0));
 -- Revoked subscriptions require an explicit trusted re-enrollment workflow.
 if exists (select 1 from public.arcade_duel_push_subscriptions s
   where s.subscription_id=p_subscription_id
     and (not s.active or s.revoked_at is not null)) then return false; end if;
 -- A subscription ID already owned by another user must not be transferred
 -- merely by submitting its ID.
 if exists (
  select 1 from public.arcade_duel_push_subscriptions s
  where s.subscription_id=p_subscription_id and s.user_id<>v_actor
 ) then return false; end if;
 -- A pending request from a different account must not be overwritten.
 if exists (
  select 1 from public.arcade_duel_push_enrollment_requests r
  where r.subscription_id=p_subscription_id
    and r.requester_user_id<>v_actor and r.status='pending'
 ) then return false; end if;
 -- Keep enrollment requests bounded. Existing requests are safe to retry.
 if exists (
  select 1 from public.arcade_duel_push_enrollment_requests r
  where r.requester_user_id=v_actor and r.subscription_id=p_subscription_id
 ) then return exists (select 1 from public.arcade_duel_push_enrollment_requests r
    where r.requester_user_id=v_actor and r.subscription_id=p_subscription_id
      and r.status in ('pending','approved')); end if;
 if (select count(*) from public.arcade_duel_push_enrollment_requests r
     where r.requester_user_id=v_actor
       and r.requested_at>=now()-interval '24 hours')>=5 then
  return false;
 end if;
 insert into public.arcade_duel_push_enrollment_requests(requester_user_id,subscription_id)
 values(v_actor,p_subscription_id)
 on conflict do nothing;
 return exists (
  select 1 from public.arcade_duel_push_enrollment_requests r
  where r.requester_user_id=v_actor and r.subscription_id=p_subscription_id
 ); -- request recorded, NOT approved for delivery
end;
$$;
revoke all on function public.arcade_duel_request_private_push(text) from public,anon,authenticated;
grant execute on function public.arcade_duel_request_private_push(text) to authenticated;
commit;
-- IMPORTANT: Possession of a subscription ID is not proof of device ownership.
-- A trusted service must verify OneSignal identity and the user's private-device
-- designation out of band before approving. No auto-approval function exists.
-- No OneSignal calls or permanent deployment in this draft.
