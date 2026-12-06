-- Chicken countdown: private, service-only, one claim per stage.
create table arcade_private.duel_countdown_push(
 duel_id uuid not null references public.arcade_duels(id),
 stage integer not null check(stage in (1080,360,180,60,30,15,5,2,0)),
 claimed_at timestamptz not null default now(),
 status text not null default 'claimed' check(status in ('claimed','sent','suppressed','failed')),
 provider_id text, finished_at timestamptz,
 primary key(duel_id,stage)
);
alter table arcade_private.duel_countdown_push enable row level security;
revoke all on arcade_private.duel_countdown_push from public,anon,authenticated;
create table arcade_private.duel_countdown_policy(starts_at timestamptz not null);
insert into arcade_private.duel_countdown_policy values(now());
alter table arcade_private.duel_countdown_policy enable row level security;
revoke all on arcade_private.duel_countdown_policy from public,anon,authenticated;
create function arcade_private.duel_countdown_stage(p_deadline timestamptz,p_now timestamptz)
returns integer language sql stable set search_path='' as $$
 select case when extract(hour from p_now at time zone 'America/New_York') >=23
 or extract(hour from p_now at time zone 'America/New_York') <8 then null
 when p_now>=p_deadline then 0
 else (select min(s) from unnest(array[1080,360,180,60,30,15,5,2]) s
 where p_deadline-p_now <= make_interval(mins=>s)) end
$$;
revoke all on function arcade_private.duel_countdown_stage(timestamptz,timestamptz) from public,anon,authenticated;
create function public.arcade_duel_claim_countdown()
returns table(duel_id uuid,stage integer,recipient uuid,challenger text,game text,deadline timestamptz)
language sql security definer set search_path='' as $$
 with candidates as (
 select d.id,d.opponent_player_id,d.challenger_name,d.game_name,
 least(d.response_deadline,d.created_at+interval '24 hours') as deadline
 from public.arcade_duels d cross join arcade_private.duel_countdown_policy policy
 where d.created_at>=policy.starts_at and d.status in ('pending','expired') and d.responded_at is null
 and extract(isodow from d.created_at at time zone 'America/New_York') between 1 and 3
 and d.created_at+interval '24 hours'<=d.response_deadline
 ), due as (
 select c.*,arcade_private.duel_countdown_stage(c.deadline,now()) as stage from candidates c
 where c.deadline>now()-interval '24 hours'
 ), eligible as (
 select d.* from due d where d.stage is not null
 and (d.stage>0 or exists(select 1 from arcade_private.duel_badge_history b
 where b.duel_id=d.id and b.player_id=d.opponent_player_id and b.badge='chicken'
 and not exists(select 1 from arcade_private.duel_badge_revocations r where r.duel_id=b.duel_id and r.player_id=b.player_id and r.badge=b.badge)))
 ), claimed as (
 insert into arcade_private.duel_countdown_push(duel_id,stage)
 select e.id,e.stage from eligible e on conflict do nothing returning duel_id,stage
 )
 select e.id,e.stage,e.opponent_player_id,e.challenger_name,e.game_name,e.deadline from eligible e join claimed c on c.duel_id=e.id and c.stage=e.stage
$$;
revoke all on function public.arcade_duel_claim_countdown() from public,anon,authenticated;
grant execute on function public.arcade_duel_claim_countdown() to service_role;
create function public.arcade_duel_countdown_still_due(p_duel uuid,p_stage integer)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.arcade_duels d
 join arcade_private.duel_countdown_push c on c.duel_id=d.id and c.stage=p_stage and c.status='claimed'
 where d.id=p_duel and d.status in ('pending','expired') and d.responded_at is null
 and arcade_private.duel_countdown_stage(least(d.response_deadline,d.created_at+interval '24 hours'),now())=p_stage
 and (p_stage=0 or d.status='pending'))
$$;
revoke all on function public.arcade_duel_countdown_still_due(uuid,integer) from public,anon,authenticated;
grant execute on function public.arcade_duel_countdown_still_due(uuid,integer) to service_role;
create function public.arcade_duel_finish_countdown(p_duel uuid,p_stage integer,p_status text,p_provider_id text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_status not in ('sent','suppressed','failed') or (p_status='sent' and coalesce(length(p_provider_id),0) not between 1 and 200) then return false; end if;
 update arcade_private.duel_countdown_push set status=p_status,provider_id=case when p_status='sent' then p_provider_id else null end,finished_at=now()
 where duel_id=p_duel and stage=p_stage and status='claimed';
 return found;
end $$;
revoke all on function public.arcade_duel_finish_countdown(uuid,integer,text,text) from public,anon,authenticated;
grant execute on function public.arcade_duel_finish_countdown(uuid,integer,text,text) to service_role;