-- DRAFT/STAGING ONLY. Requires enrollment and targeting review schemas.
-- Trusted backend MUST independently validate OneSignal ownership and private
-- device classification BEFORE calling this service-role-only review RPC.
-- A boolean attestation is not evidence by itself. Never expose service key.
begin;
alter table public.arcade_duel_push_enrollment_requests
 add column if not exists review_reason text,
 add column if not exists provider_evidence_ref text;

create or replace function public.arcade_duel_review_private_push(
 p_request_id uuid,p_approve boolean,p_provider_evidence_ref text,p_reason text
) returns boolean
language plpgsql security definer set search_path=''
as $$
declare v_request public.arcade_duel_push_enrollment_requests%rowtype;
begin
 if auth.role() is distinct from 'service_role' then
  raise exception 'service role required' using errcode='42501';
 end if;
 if p_request_id is null or p_approve is null then return false; end if;
 if p_reason is null or length(btrim(p_reason)) not between 8 and 500 then
  return false;
 end if;
 if p_approve and
   (p_provider_evidence_ref is null or length(btrim(p_provider_evidence_ref)) not between 8 and 200)
 then return false; end if;
 select * into v_request
 from public.arcade_duel_push_enrollment_requests
 where id=p_request_id for update;
 if not found or v_request.status<>'pending' then return false; end if;
 -- The service MUST have verified ownership and private-device status externally.
 -- Reject requests for revoked/unverified Player Pass identities.
 if p_approve and not exists(
  select 1 from public.arcade_test_player_pass_devices p
  where p.user_id=v_request.requester_user_id and p.active and p.revoked_at is null
 ) then return false; end if;
 if p_approve then
  -- A revoked subscription is a tombstone: stale pending approval must not\n  -- silently reactivate an opted-out device. Explicit re-enrollment is future work.\n  if exists(\n   select 1 from public.arcade_duel_push_subscriptions s\n   where s.subscription_id=v_request.subscription_id\n     and (not s.active or s.revoked_at is not null)\n  ) then return false; end if;\n  -- Never reassign an already-mapped subscription to a different user.
  if exists(
   select 1 from public.arcade_duel_push_subscriptions s
   where s.subscription_id=v_request.subscription_id
     and s.user_id<>v_request.requester_user_id
  ) then return false; end if;
  insert into public.arcade_duel_push_subscriptions(
    subscription_id,user_id,device_kind,active,verified_at,revoked_at
  ) values(v_request.subscription_id,v_request.requester_user_id,'private',true,now(),null)
  on conflict(subscription_id) do update
  set active=true,verified_at=now(),revoked_at=null
  where public.arcade_duel_push_subscriptions.user_id=excluded.user_id
    and public.arcade_duel_push_subscriptions.device_kind='private';
  if not found then return false; end if;
 end if;
 update public.arcade_duel_push_enrollment_requests
 set status=case when p_approve then 'approved' else 'rejected' end,
     reviewed_at=now(),review_reason=left(p_reason,500),
     provider_evidence_ref=case when p_approve then p_provider_evidence_ref else null end
 where id=p_request_id;
 return true;
end;
$$;
revoke all on function public.arcade_duel_review_private_push(uuid,boolean,text,text)
 from public,anon,authenticated;
grant execute on function public.arcade_duel_review_private_push(uuid,boolean,text,text)
 to service_role;
commit;
-- IMPORTANT: This function cannot itself authenticate OneSignal evidence.
-- Only a trusted backend that performed real provider verification may approve.
-- Shared tablets must never be approved, even if they have a subscription ID.
-- No OneSignal calls, worker, or production activation is included.
