create table arcade_private.honorless_dog_actions (
 id bigint generated always as identity primary key,
 player_id uuid not null references arcade_private.player_pass_players(id),
 action text not null check(action in ('issue','pardon')),
 reason text not null check(length(trim(reason)) between 1 and 500),
 acted_at timestamptz not null default now(),
 acted_by uuid not null
);
alter table arcade_private.honorless_dog_actions enable row level security;
revoke all on arcade_private.honorless_dog_actions from public,anon,authenticated;
create index honorless_dog_player_action on arcade_private.honorless_dog_actions(player_id,id desc);
create view arcade_private.honorless_dog_state as select distinct on(player_id) player_id,action,acted_at from arcade_private.honorless_dog_actions order by player_id,id desc;
revoke all on arcade_private.honorless_dog_state from public,anon,authenticated;
create function public.arcade_honorless_dog_players() returns table(player text,active boolean,issued_at timestamptz)
language sql stable security definer set search_path='' as $$
 select p.iscored_handle,coalesce(s.action='issue',false),case when s.action='issue' then s.acted_at end
 from arcade_private.player_pass_players p left join arcade_private.honorless_dog_state s on s.player_id=p.id
 where s.action='issue' or public.arcade_operator_is_active_admin(auth.uid())
 order by p.iscored_handle;
$$;
revoke all on function public.arcade_honorless_dog_players() from public;
grant execute on function public.arcade_honorless_dog_players() to anon,authenticated;
create function public.arcade_honorless_dog_action(p_player text,p_action text,p_reason text) returns boolean
language plpgsql security definer set search_path='' as $$
declare v_player uuid; v_last text;
begin
 if not public.arcade_operator_is_active_admin(auth.uid()) then raise exception 'Operator required' using errcode='42501'; end if;
 if p_action is null or p_action not in ('issue','pardon') or p_reason is null or length(trim(p_reason)) not between 1 and 500 then raise exception 'Valid action and reason required'; end if;
 select id into v_player from arcade_private.player_pass_players where iscored_handle=p_player for update;
 if v_player is null then return false; end if;
 select action into v_last from arcade_private.honorless_dog_actions where player_id=v_player order by id desc limit 1;
 if (p_action='issue' and v_last='issue') or (p_action='pardon' and v_last is distinct from 'issue') then return false; end if;
 insert into arcade_private.honorless_dog_actions(player_id,action,reason,acted_by) values(v_player,p_action,trim(p_reason),auth.uid());
 return true;
end $$;
revoke all on function public.arcade_honorless_dog_action(text,text,text) from public,anon;
grant execute on function public.arcade_honorless_dog_action(text,text,text) to authenticated;