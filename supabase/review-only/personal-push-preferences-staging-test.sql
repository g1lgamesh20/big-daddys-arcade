-- STAGING ONLY. Rollback-only preference policy integration test.
-- Creates the draft preference schema inside the transaction, exercises it,
-- and rolls everything back. Never run on production.
begin;
create table arcade_private.player_push_preferences (
 player_id uuid primary key references arcade_private.player_pass_players(id) on delete cascade,
 trash_talk_enabled boolean not null,
 props_enabled boolean not null,
 initialized_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table arcade_private.player_push_preferences enable row level security;
revoke all on arcade_private.player_push_preferences from public,anon,authenticated;
create function public.arcade_personal_push_preference(p_player_id uuid,p_kind text)
returns boolean language sql security definer set search_path='' as $$
 select case when p_kind='medal_props' then p.props_enabled
 when p_kind='medal_trash_talk' then p.trash_talk_enabled else null end
 from arcade_private.player_push_preferences p
 join arcade_private.player_pass_players a on a.id=p.player_id
 where a.id=p_player_id
$$;
revoke all on function public.arcade_personal_push_preference(uuid,text)
 from public,anon,authenticated;
grant execute on function public.arcade_personal_push_preference(uuid,text) to service_role;
do $$
declare p uuid; v boolean;
begin
 insert into arcade_private.player_pass_players(iscored_handle)
 values('TESTPUSHQA') returning id into p;
 select public.arcade_personal_push_preference(p,'medal_trash_talk') into v;
 if v is not null then raise exception 'FAIL: unknown preference'; end if;
 insert into arcade_private.player_push_preferences(player_id,trash_talk_enabled,props_enabled)
 values(p,true,false);
 if public.arcade_personal_push_preference(p,'medal_trash_talk') is distinct from true
   or public.arcade_personal_push_preference(p,'medal_props') is distinct from false
 then raise exception 'FAIL: first toggle values'; end if;
 update arcade_private.player_push_preferences
 set trash_talk_enabled=false,props_enabled=true where player_id=p;
 if public.arcade_personal_push_preference(p,'medal_trash_talk') is distinct from false
   or public.arcade_personal_push_preference(p,'medal_props') is distinct from true
 then raise exception 'FAIL: changed toggle values'; end if;
 if public.arcade_personal_push_preference(p,'achievement') is not null
 then raise exception 'FAIL: unsupported kind'; end if;
 if has_function_privilege('anon','public.arcade_personal_push_preference(uuid,text)','EXECUTE')
   or has_function_privilege('authenticated','public.arcade_personal_push_preference(uuid,text)','EXECUTE')
 then raise exception 'FAIL: browser execute privilege'; end if;
end $$;
select 'PASS: unknown, enabled, disabled, unsupported, unauthorized' result;
rollback;
