-- REVIEW ONLY: verified Player Pass opt-out and trusted service revocation.
-- Requires duel-private-push-targets-review.sql and enrollment draft.
-- No OneSignal API calls; revocation removes eligibility for future target lookup.
begin;
create or replace function public.arcade_duel_revoke_my_push(p_subscription_id text)
returns boolean language plpgsql security definer set search_path=''
as $revoke$
declare v_actor uuid:=auth.uid(); v_cancelled boolean:=false;
begin
 if auth.role() is distinct from 'authenticated' or v_actor is null then
  raise exception 'authenticated Player Pass required' using errcode='42501';
 end if;
 if p_subscription_id is null or length(p_subscription_id) not between 8 and 200 then
  return false;
 end if;
 -- Cancel pending enrollment first, including requests not yet approved.
 update public.arcade_duel_push_enrollment_requests r
 set status='rejected',reviewed_at=now()
 where r.subscription_id=p_subscription_id
   and r.requester_user_id=v_actor and r.status='pending';
 v_cancelled:=found;
 -- Capture whether a pending request was cancelled.
 -- Do not allow a user to revoke someone else's subscription.
 update public.arcade_duel_push_subscriptions s
 set active=false,revoked_at=now()
 where s.subscription_id=p_subscription_id and s.user_id=v_actor
   and s.active and s.revoked_at is null;
 return found or v_cancelled;
end;
$revoke$;
revoke all on function public.arcade_duel_revoke_my_push(text) from public,anon,authenticated;
grant execute on function public.arcade_duel_revoke_my_push(text) to authenticated;

create or replace function public.arcade_duel_service_revoke_push(
 p_subscription_id text,p_reason text
) returns boolean language plpgsql security definer set search_path=''
as $service_revoke$
declare v_cancelled boolean:=false;
begin
 if auth.role() is distinct from 'service_role' then
  raise exception 'service role required' using errcode='42501';
 end if;
 if p_subscription_id is null or length(p_subscription_id) not between 8 and 200
    or p_reason is null or length(btrim(p_reason)) not between 8 and 500 then
  return false;
 end if;
 -- Cancel outstanding requests even when no approved mapping exists.
 update public.arcade_duel_push_enrollment_requests r
 set status='rejected',reviewed_at=now(),review_reason=p_reason
 where r.subscription_id=p_subscription_id and r.status='pending';
 v_cancelled:=found;
 update public.arcade_duel_push_subscriptions s
 set active=false,revoked_at=now()
 where s.subscription_id=p_subscription_id and s.active and s.revoked_at is null;
 return found or v_cancelled;
end;
$service_revoke$;
revoke all on function public.arcade_duel_service_revoke_push(text,text)
 from public,anon,authenticated;
grant execute on function public.arcade_duel_service_revoke_push(text,text) to service_role;
commit;
-- CRITICAL: Opt-out must also remove the OneSignal external_id/alias mapping
-- or suppress delivery at provider level; this draft only changes local routing.
-- Both user and service revocation cancel pending requests, preventing stale
-- approval. Explicit re-enrollment still needs a separately verified workflow.
-- Never interpret SQL revocation as proof that OneSignal itself unsubscribed.
