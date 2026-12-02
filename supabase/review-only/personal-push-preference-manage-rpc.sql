-- REVIEW ONLY. Service-role RPC; Edge Function must verify auth token first.
-- Browser may request only get or set of its own toggles, never player_id.
create or replace function public.arcade_personal_push_manage_preference(
 p_auth_user_id uuid,p_action text,p_kind text default null,p_enabled boolean default null
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_player uuid;v_count integer;v_props boolean;v_trash boolean;
begin
 if p_auth_user_id is null or p_action is null or p_action not in ('get','set') then
   raise exception 'Invalid preference request';
 end if;
 select count(distinct d.player_id),(array_agg(distinct d.player_id))[1]
 into v_count,v_player
 from arcade_private.player_pass_devices d
 where d.auth_user_id=p_auth_user_id and d.revoked_at is null;
 if v_count<>1 then raise exception 'Active Player Pass required';end if;
 if p_action='set' then
   if p_kind is null or p_kind not in ('medal_props','medal_trash_talk') or p_enabled is null then
     raise exception 'Invalid preference toggle';
   end if;
   -- Unknown preferences cannot be silently initialized by an update.
   update arcade_private.player_push_preferences p
   set props_enabled=case when p_kind='medal_props' then p_enabled else p.props_enabled end,
       trash_talk_enabled=case when p_kind='medal_trash_talk' then p_enabled else p.trash_talk_enabled end,
       updated_at=now()
   where p.player_id=v_player;
   if not found then raise exception 'Preferences not initialized';end if;
 end if;
 select p.props_enabled,p.trash_talk_enabled into v_props,v_trash
 from arcade_private.player_push_preferences p where p.player_id=v_player;
 return jsonb_build_object('ok',true,'initialized',found,
   'props_enabled',v_props,'trash_talk_enabled',v_trash);
end;
$$;
revoke all on function public.arcade_personal_push_manage_preference(uuid,text,text,boolean)
 from public,anon,authenticated;
grant execute on function public.arcade_personal_push_manage_preference(uuid,text,text,boolean)
 to service_role;
