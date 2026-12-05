create table arcade_private.duel_starting_bests(duel_id uuid primary key references public.arcade_duels(id),observed_at timestamptz not null,challenger_best bigint not null check(challenger_best>=0),opponent_best bigint not null check(opponent_best>=0));
alter table arcade_private.duel_starting_bests enable row level security;
revoke all on arcade_private.duel_starting_bests from public,anon,authenticated;
create view arcade_private.duel_achievement_candidates as
with completed as (
 select d.id duel_id,d.challenger_player_id,d.opponent_player_id,d.game_name,e.occurred_at,e.challenger_score,e.opponent_score
 from public.arcade_duels d join public.arcade_duel_public_events e on e.duel_id=d.id and e.event_type='completed'
 where d.status='resolved' and (e.resolution_type='played' and e.challenger_score is not null and e.opponent_score is not null or e.resolution_type in ('challenger_no_show','opponent_no_show','double_no_show') and exists(select 1 from arcade_private.duel_cutoff_reviews r where r.duel_id=d.id and r.resolution_type=e.resolution_type))
), played as (
 select c.*,v.player_id,v.rival_id,v.score,v.other_score,v.challenged,(v.score is not null and (v.other_score is null or v.score>v.other_score)) won
 from completed c cross join lateral (values(c.challenger_player_id,c.opponent_player_id,c.challenger_score,c.opponent_score,false),(c.opponent_player_id,c.challenger_player_id,c.opponent_score,c.challenger_score,true)) v(player_id,rival_id,score,other_score,challenged)
), seq as (
 select p.*, count(*) filter(where score is not null) over w plays, count(*) filter(where won) over w wins, count(*) filter(where not won) over w breaks
 from played p window w as(partition by player_id order by occurred_at,duel_id rows unbounded preceding)
), streak as (
 select s.*,count(*) filter(where won) over(partition by player_id,breaks order by occurred_at,duel_id rows unbounded preceding) run
 from seq s
), candidates as (
 select d.challenger_player_id player_id,d.id duel_id,d.game_name,d.created_at occurred_at,'duel_issue' kind from public.arcade_duels d join public.arcade_duel_public_events e on e.duel_id=d.id and e.event_type='issued'
 union all
 select s.player_id,s.duel_id,s.game_name,s.occurred_at,a.kind from streak s cross join lateral(values
 ('duel_answer',s.challenged and s.score is not null),
 ('duel_first_blood',s.won),('duel_roll',s.won and s.run>=3),('duel_undefeated',s.won and s.run>=5),
 ('duel_five_wins',s.won and s.wins>=5),('duel_25_wins',s.won and s.wins>=25),('duel_50_wins',s.won and s.wins>=50),
 ('duel_seasoned',s.score is not null and s.plays>=10),('duel_25_plays',s.score is not null and s.plays>=25),('duel_50_plays',s.score is not null and s.plays>=50),
 ('duel_wrong_guy',s.challenged and s.won and s.other_score is not null and exists(select 1 from arcade_private.duel_starting_bests b where b.duel_id=s.duel_id and b.challenger_best>b.opponent_best)),
 ('duel_revenge',s.won and exists(select 1 from played p where p.player_id=s.rival_id and p.rival_id=s.player_id and p.won and p.score is not null and p.other_score is not null and p.occurred_at<s.occurred_at)),
 ('duel_chicken_no_more',s.score is not null and exists(select 1 from arcade_private.duel_badge_history h where h.player_id=s.player_id and h.badge='chicken' and h.occurred_at<s.occurred_at and not exists(select 1 from arcade_private.duel_badge_revocations r where r.duel_id=h.duel_id and r.player_id=h.player_id and r.badge=h.badge))),
 ('duel_ghost_return',s.score is not null and exists(select 1 from arcade_private.duel_badge_history h where h.player_id=s.player_id and h.badge='ghost' and h.occurred_at<s.occurred_at and not exists(select 1 from arcade_private.duel_badge_revocations r where r.duel_id=h.duel_id and r.player_id=h.player_id and r.badge=h.badge)))
 ) a(kind,eligible) where a.eligible
)
select distinct on(player_id,kind) player_id,kind,duel_id,game_name,occurred_at from candidates order by player_id,kind,occurred_at,duel_id;
revoke all on arcade_private.duel_achievement_candidates from public,anon,authenticated;
create table arcade_private.duel_achievement_awards(player_id uuid not null references arcade_private.player_pass_players(id),kind text not null,duel_id uuid not null references public.arcade_duels(id),game_name text not null,occurred_at timestamptz not null,primary key(player_id,kind));
alter table arcade_private.duel_achievement_awards enable row level security;
revoke all on arcade_private.duel_achievement_awards from public,anon,authenticated;
create function arcade_private.refresh_duel_achievements() returns void language sql security definer set search_path='' as $$
insert into arcade_private.duel_achievement_awards select * from arcade_private.duel_achievement_candidates on conflict do nothing;
$$;
revoke all on function arcade_private.refresh_duel_achievements() from public,anon,authenticated;
create function arcade_private.duel_achievement_trigger() returns trigger language plpgsql security definer set search_path='' as $$ begin perform arcade_private.refresh_duel_achievements(); return new; end $$;
revoke all on function arcade_private.duel_achievement_trigger() from public,anon,authenticated;
create trigger duel_achievement_after_state after insert or update of status on public.arcade_duels for each row execute function arcade_private.duel_achievement_trigger();
create trigger duel_achievement_after_event after insert on public.arcade_duel_public_events for each row execute function arcade_private.duel_achievement_trigger();
select arcade_private.refresh_duel_achievements();
create function public.arcade_duel_permanent_awards() returns table(id text,type text,player text,date text,game text,duel_id uuid) language sql stable security definer set search_path='' as $$
select a.kind||':'||p.iscored_handle,a.kind,p.iscored_handle,to_char(a.occurred_at at time zone 'America/New_York','YYYY-MM-DD'),a.game_name,a.duel_id from arcade_private.duel_achievement_awards a join arcade_private.player_pass_players p on p.id=a.player_id order by a.occurred_at,a.kind;
$$;
revoke all on function public.arcade_duel_permanent_awards() from public;
grant execute on function public.arcade_duel_permanent_awards() to anon,authenticated;
create function public.arcade_duel_create_with_bests(p_auth_user uuid,p_opponent_id uuid,p_game_id bigint,p_request_key uuid,p_oath_accepted boolean,p_observed_at timestamptz,p_bests jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb; d public.arcade_duels%rowtype; a bigint; b bigint; opponent text;
begin
 if p_auth_user is null then raise exception 'Verified identity required'; end if;
 perform set_config('request.jwt.claim.sub',p_auth_user::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',p_auth_user::text)::text,true);
 result:=public.arcade_duel_create(p_opponent_id,p_game_id,p_oath_accepted,p_request_key);
 if result->>'ok'='true' and coalesce(result->>'replayed','false')='false' and p_observed_at between now()-interval '60 seconds' and now() then
 select * into d from public.arcade_duels where id=(result->>'id')::uuid;
 select iscored_handle into opponent from arcade_private.player_pass_players where id=d.opponent_player_id;
 if (p_bests->>d.challenger_name) ~ '^[0-9]{1,16}$' and (p_bests->>opponent) ~ '^[0-9]{1,16}$' then
 a:=(p_bests->>d.challenger_name)::bigint;b:=(p_bests->>opponent)::bigint;
 insert into arcade_private.duel_starting_bests values(d.id,p_observed_at,a,b) on conflict do nothing;
 end if;
 end if;
 return result;
end $$;
revoke all on function public.arcade_duel_create_with_bests(uuid,uuid,bigint,uuid,boolean,timestamptz,jsonb) from public,anon,authenticated;
grant execute on function public.arcade_duel_create_with_bests(uuid,uuid,bigint,uuid,boolean,timestamptz,jsonb) to service_role;