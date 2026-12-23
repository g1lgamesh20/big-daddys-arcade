create table arcade_private.guy_night_badge_actions (
  id bigint generated always as identity primary key,
  player_id uuid not null references arcade_private.player_pass_players(id),
  badge text not null check (badge in ('scumbag','hero')),
  action text not null check (action in ('issue','remove')),
  reason text not null check (length(btrim(reason)) between 1 and 500),
  acted_by uuid not null,
  acted_at timestamptz not null default now()
);
alter table arcade_private.guy_night_badge_actions enable row level security;
revoke all on arcade_private.guy_night_badge_actions from public, anon, authenticated;
create index guy_night_badge_actions_latest on arcade_private.guy_night_badge_actions (badge,player_id,id desc);
create schema arcade_guy_night_badges_api;
revoke all on schema arcade_guy_night_badges_api from public, anon, authenticated;
grant usage on schema arcade_guy_night_badges_api to anon, authenticated;

create function arcade_guy_night_badges_api.players() returns table(player text,badge text,active boolean,issued_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with current_state as (
    select distinct on (a.badge,a.player_id) a.badge,a.player_id,a.action,a.acted_at
    from arcade_private.guy_night_badge_actions a order by a.badge,a.player_id,a.id desc
  )
  select p.iscored_handle, b.badge, coalesce(s.action='issue',false),
    case when s.action='issue' then s.acted_at end
  from arcade_private.player_pass_players p
  cross join (values ('scumbag'::text),('hero'::text)) b(badge)
  left join current_state s on s.player_id=p.id and s.badge=b.badge
  where s.action='issue' or (auth.uid() is not null and public.arcade_operator_is_active_admin(auth.uid()))
  order by p.iscored_handle,b.badge;
$$;

create function arcade_guy_night_badges_api.act(p_player text,p_badge text,p_action text,p_reason text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_player uuid; v_last text; v_actor uuid:=auth.uid();
begin
  if v_actor is null or not public.arcade_operator_is_active_admin(v_actor) then
    raise exception 'Operator required' using errcode='42501';
  end if;
  if p_badge is null or p_badge not in ('scumbag','hero') or p_action is null or p_action not in ('issue','remove')
     or p_reason is null or length(btrim(p_reason)) not between 1 and 500 then
    raise exception 'Valid badge, action and reason required' using errcode='22023';
  end if;
  select id into v_player from arcade_private.player_pass_players where iscored_handle=p_player;
  if v_player is null then return false; end if;
  -- Serialize assignments so even concurrent operator requests cannot create two holders.
  lock table arcade_private.guy_night_badge_actions in share row exclusive mode;
  select action into v_last from arcade_private.guy_night_badge_actions
    where player_id=v_player and badge=p_badge order by id desc limit 1;
  if (p_action='issue' and v_last='issue') or (p_action='remove' and v_last is distinct from 'issue') then return false; end if;
  if p_action='issue' then
    insert into arcade_private.guy_night_badge_actions(player_id,badge,action,reason,acted_by)
      select active.player_id,p_badge,'remove',left('Reassigned: '||btrim(p_reason),500),v_actor
      from (select distinct on (a.player_id) a.player_id,a.action
            from arcade_private.guy_night_badge_actions a
            where a.badge=p_badge order by a.player_id,a.id desc) active
      where active.action='issue' and active.player_id<>v_player;
  end if;
  insert into arcade_private.guy_night_badge_actions(player_id,badge,action,reason,acted_by)
    values(v_player,p_badge,p_action,btrim(p_reason),v_actor);
  return true;
end $$;

revoke all on function arcade_guy_night_badges_api.players() from public,anon,authenticated;
revoke all on function arcade_guy_night_badges_api.act(text,text,text,text) from public,anon,authenticated;
grant execute on function arcade_guy_night_badges_api.players() to anon,authenticated;
grant execute on function arcade_guy_night_badges_api.act(text,text,text,text) to authenticated;

create function public.arcade_guy_night_badges() returns table(player text,badge text,active boolean,issued_at timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from arcade_guy_night_badges_api.players(); $$;
create function public.arcade_guy_night_badge_action(p_player text,p_badge text,p_action text,p_reason text) returns boolean
language sql security invoker set search_path = '' as $$ select arcade_guy_night_badges_api.act(p_player,p_badge,p_action,p_reason); $$;
revoke all on function public.arcade_guy_night_badges() from public,anon,authenticated;
revoke all on function public.arcade_guy_night_badge_action(text,text,text,text) from public,anon,authenticated;
grant execute on function public.arcade_guy_night_badges() to anon,authenticated;
grant execute on function public.arcade_guy_night_badge_action(text,text,text,text) to authenticated;