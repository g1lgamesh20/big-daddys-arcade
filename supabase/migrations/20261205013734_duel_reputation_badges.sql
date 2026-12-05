create table arcade_private.duel_badge_policy (singleton boolean primary key check(singleton), starts_at timestamptz not null default now());
insert into arcade_private.duel_badge_policy(singleton) values(true);
alter table arcade_private.duel_badge_policy enable row level security;
create table arcade_private.duel_badge_revocations (
 duel_id uuid not null references public.arcade_duels(id), player_id uuid not null references arcade_private.player_pass_players(id),
 badge text not null check(badge in ('chicken','ghost','warrior','gladiator')), revoked_at timestamptz not null default now(), revoked_by uuid not null, reason text not null check(length(trim(reason)) between 1 and 500), primary key(duel_id,player_id,badge));
alter table arcade_private.duel_badge_revocations enable row level security;
revoke all on arcade_private.duel_badge_policy, arcade_private.duel_badge_revocations from public,anon,authenticated;
create view arcade_private.duel_badge_history as
with completed as (
 select d.id duel_id, d.challenger_player_id, d.opponent_player_id, e.occurred_at, e.challenger_score,e.opponent_score,e.resolution_type,e.result_detail,d.game_name
 from public.arcade_duels d join public.arcade_duel_public_events e on e.duel_id=d.id and e.event_type='completed'
 where d.status='resolved' and (e.resolution_type='played' and e.challenger_score is not null and e.opponent_score is not null
 or e.resolution_type in ('challenger_no_show','opponent_no_show','double_no_show') and exists(select 1 from arcade_private.duel_cutoff_reviews r where r.duel_id=d.id and r.resolution_type=e.resolution_type))
), participation as (
 select c.*,v.player_id,v.opponent_id,v.score,v.other_score from completed c cross join lateral (values
 (c.challenger_player_id,c.opponent_player_id,c.challenger_score,c.opponent_score),
 (c.opponent_player_id,c.challenger_player_id,c.opponent_score,c.challenger_score)) v(player_id,opponent_id,score,other_score)
), chickens as (
 select d.id duel_id,d.opponent_player_id player_id,d.challenger_player_id opponent_id,d.game_name,
 least(coalesce(d.responded_at,'infinity'::timestamptz),case when extract(isodow from d.created_at at time zone 'America/New_York') between 1 and 3 and d.created_at+interval '24 hours'<=d.response_deadline and (d.responded_at is null or d.responded_at>=d.created_at+interval '24 hours') then d.created_at+interval '24 hours' else 'infinity'::timestamptz end) occurred_at,
 'chicken'::text badge,'Challenge declined or unanswered for 24 hours.'::text result_detail
 from public.arcade_duels d cross join arcade_private.duel_badge_policy policy
 where d.created_at>=policy.starts_at and (d.status='declined' or (extract(isodow from d.created_at at time zone 'America/New_York') between 1 and 3 and d.created_at+interval '24 hours'<=d.response_deadline and (d.responded_at is null or d.responded_at>=d.created_at+interval '24 hours') and d.status in ('pending','accepted','awaiting_scores','resolved','expired')))
), earned as (
 select duel_id,player_id,opponent_id,game_name,occurred_at,case when score is null then 'ghost' when other_score is null or score>other_score then 'gladiator' when score<other_score then 'warrior' end badge,result_detail from participation
 union all select duel_id,player_id,opponent_id,game_name,occurred_at,badge,result_detail from chickens
)
select e.*,((e.occurred_at at time zone 'America/New_York')+interval '3 months') at time zone 'America/New_York' expires_at,
 (select min(p.occurred_at) from participation p where p.player_id=e.player_id and p.score is not null and (p.duel_id<>e.duel_id or e.badge='chicken') and p.occurred_at>e.occurred_at) cleared_at
 from earned e where e.badge is not null and e.occurred_at<=now();
revoke all on arcade_private.duel_badge_history from public,anon,authenticated;
create function public.arcade_duel_active_badges() returns table(duel_id uuid,player text,opponent text,game_name text,badge text,earned_at timestamptz,expires_at timestamptz,result_detail text)
language sql stable security definer set search_path='' as $$
select h.duel_id,p.iscored_handle,o.iscored_handle,h.game_name,h.badge,h.occurred_at,h.expires_at,h.result_detail
from arcade_private.duel_badge_history h join arcade_private.player_pass_players p on p.id=h.player_id join arcade_private.player_pass_players o on o.id=h.opponent_id
where h.cleared_at is null and h.expires_at>now() and not exists(select 1 from arcade_private.duel_badge_revocations r where r.duel_id=h.duel_id and r.player_id=h.player_id and r.badge=h.badge)
order by h.occurred_at desc,h.duel_id;
$$;
revoke all on function public.arcade_duel_active_badges() from public;
grant execute on function public.arcade_duel_active_badges() to anon,authenticated;
create function public.arcade_duel_revoke_badge(p_duel_id uuid,p_player text,p_badge text,p_reason text) returns boolean
language plpgsql security definer set search_path='' as $$
declare v_player uuid; begin
 if not public.arcade_operator_is_active_admin(auth.uid()) then raise exception 'Operator required' using errcode='42501'; end if;
 if p_reason is null or length(trim(p_reason)) not between 1 and 500 then raise exception 'Reason required'; end if;
 select h.player_id into v_player from arcade_private.duel_badge_history h join arcade_private.player_pass_players p on p.id=h.player_id where h.duel_id=p_duel_id and p.iscored_handle=p_player and h.badge=p_badge and h.cleared_at is null and h.expires_at>now();
 if v_player is null then return false; end if;
 insert into arcade_private.duel_badge_revocations(duel_id,player_id,badge,revoked_by,reason) values(p_duel_id,v_player,p_badge,auth.uid(),trim(p_reason)) on conflict do nothing;
 return found;
end $$;
revoke all on function public.arcade_duel_revoke_badge(uuid,text,text,text) from public,anon;
grant execute on function public.arcade_duel_revoke_badge(uuid,text,text,text) to authenticated;