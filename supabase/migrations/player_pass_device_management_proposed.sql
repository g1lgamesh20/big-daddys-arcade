-- Additive Player Pass device-management RPCs. Existing data untouched.
-- Public schema RPCs callable ONLY by service_role; Edge Function authenticates DON.
create or replace function public.arcade_player_pass_list_devices(p_handle text, p_operator_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare result jsonb;
begin
  if p_operator_id is null or not coalesce(public.arcade_operator_is_active_admin(p_operator_id),false)
     or p_handle is null or upper(trim(p_handle)) !~ '^[A-Z0-9 ]{1,24}$'
     or upper(trim(p_handle)) = 'DON' then
    raise exception 'not authorized' using errcode='42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'device_id',d.id,'active',d.revoked_at is null,
    'activated_at',d.activated_at,'revoked_at',d.revoked_at
  ) order by d.activated_at), '[]'::jsonb) into result
  from arcade_private.player_pass_devices d
  join arcade_private.player_pass_players p on p.id=d.player_id
  where p.iscored_handle=upper(trim(p_handle));
  return result;
end;
$$;
revoke all on function public.arcade_player_pass_list_devices(text,uuid) from public,anon,authenticated;
grant execute on function public.arcade_player_pass_list_devices(text,uuid) to service_role;

create or replace function public.arcade_player_pass_revoke_device(p_handle text,p_device_id uuid,p_operator_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare changed uuid;
begin
  if p_operator_id is null or not coalesce(public.arcade_operator_is_active_admin(p_operator_id),false)
     or p_handle is null or upper(trim(p_handle)) !~ '^[A-Z0-9 ]{1,24}$'
     or upper(trim(p_handle)) = 'DON' or p_device_id is null then
    raise exception 'not authorized' using errcode='42501';
  end if;
  update arcade_private.player_pass_devices d
  set revoked_at=now()
  from arcade_private.player_pass_players p
  where d.id=p_device_id and d.player_id=p.id
    and p.iscored_handle=upper(trim(p_handle))
    and d.revoked_at is null
  returning d.id into changed;
  if changed is null then return false; end if;
  insert into arcade_private.player_pass_audit(device_id,event_type,details)
  values(changed,'device_revoked',pg_catalog.jsonb_build_object('operator_id',p_operator_id));
  return true;
end;
$$;
revoke all on function public.arcade_player_pass_revoke_device(text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.arcade_player_pass_revoke_device(text,uuid,uuid) to service_role;
