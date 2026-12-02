-- REVIEW ONLY — deploy together with the private registry, not independently.
-- Public RPC is callable by service_role only. Browser roles have NO EXECUTE.
-- Service-role Edge Function must validate the Supabase access token first.
create or replace function public.arcade_personal_push_bind(
  p_auth_user_id uuid,
  p_subscription_id text,
  p_action text
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_device_id uuid;
  v_count integer;
  v_owner uuid;
  v_changed integer;
begin
  if p_auth_user_id is null or p_action not in ('bind','unbind') or
     p_subscription_id !~ '^[a-zA-Z0-9-]{8,200}$' then
    raise exception 'Invalid personal push request';
  end if;
  select count(*), (array_agg(d.id))[1] into v_count,v_device_id
  from arcade_private.player_pass_devices d
  where d.auth_user_id=p_auth_user_id and d.revoked_at is null;
  if v_count <> 1 then raise exception 'Active Player Pass required'; end if;
  -- Serialize replacement on this device and claims for this subscription.
  -- The subscription row may not exist yet, so SELECT FOR UPDATE alone
  -- cannot prevent two concurrent first-time claims from racing.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('push-device:' || v_device_id::text, 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('push-sub:' || p_subscription_id, 0));
  if p_action='unbind' then
    update arcade_private.player_push_subscriptions s
       set revoked_at=now(),updated_at=now()
     where s.device_id=v_device_id and s.subscription_id=p_subscription_id
       and s.revoked_at is null;
    return jsonb_build_object('ok',true,'action','unbind');
  end if;
  -- Lock the subscription record to avoid concurrent reassignment.
  select s.device_id into v_owner
  from arcade_private.player_push_subscriptions s
  where s.subscription_id=p_subscription_id for update;
  if v_owner is not null and v_owner <> v_device_id then
    raise exception 'Subscription already associated';
  end if;
  -- Retire this device's previous subscriptions on replacement.
  update arcade_private.player_push_subscriptions s
     set revoked_at=now(),updated_at=now()
   where s.device_id=v_device_id and s.subscription_id<>p_subscription_id
     and s.revoked_at is null;
  insert into arcade_private.player_push_subscriptions(device_id,subscription_id)
    values(v_device_id,p_subscription_id)
  on conflict (subscription_id) do update
    set revoked_at=null,updated_at=now()
    where arcade_private.player_push_subscriptions.device_id=excluded.device_id;
  get diagnostics v_changed = row_count;
  if v_changed <> 1 then raise exception 'Subscription already associated'; end if;
  return jsonb_build_object('ok',true,'action','bind');
end;
$$;
revoke all on function public.arcade_personal_push_bind(uuid,text,text)
  from public,anon,authenticated;
grant execute on function public.arcade_personal_push_bind(uuid,text,text)
  to service_role;
-- IMPORTANT: do not expose arcade_private in PostgREST db schemas.
