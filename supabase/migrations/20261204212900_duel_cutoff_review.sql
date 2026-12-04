-- Missing approved scores are never proof of nonattendance.
alter table public.arcade_duel_public_events add column if not exists resolution_type text;
update public.arcade_duel_public_events set resolution_type='played'
 where event_type='completed' and challenger_score is not null and opponent_score is not null and resolution_type is null;
alter table public.arcade_duel_public_events add constraint arcade_duel_resolution_type_check check (
 resolution_type is null or (event_type='completed' and (
  (resolution_type='played' and challenger_score is not null and opponent_score is not null) or
  (resolution_type='challenger_no_show' and challenger_score is null and opponent_score is not null and winner_name is not null and winner_name=opponent_name) or
  (resolution_type='opponent_no_show' and challenger_score is not null and opponent_score is null and winner_name is not null and winner_name=challenger_name) or
  (resolution_type='double_no_show' and challenger_score is null and opponent_score is null and winner_name is null)
 )));
grant select(resolution_type) on public.arcade_duel_public_events to service_role;
create table if not exists arcade_private.duel_cutoff_reviews (
 duel_id uuid primary key references public.arcade_duels(id),
 reviewed_by uuid not null,
 reviewed_at timestamptz not null default now(),
 challenger_score_id text,
 opponent_score_id text,
 resolution_type text not null check(resolution_type in ('challenger_no_show','opponent_no_show','double_no_show'))
);
alter table arcade_private.duel_cutoff_reviews enable row level security;
revoke all on arcade_private.duel_cutoff_reviews from public,anon,authenticated,service_role;
create or replace function public.arcade_duel_mark_awaiting_scores(p_duel_id uuid,p_operator_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_operator_id is null or not public.arcade_operator_is_active_admin(p_operator_id) then
  raise exception 'Operator required' using errcode='42501';
 end if;
 update public.arcade_duels set status='awaiting_scores' where id=p_duel_id and status='accepted' and now()>=score_deadline;
 return found;
end $$;
revoke all on function public.arcade_duel_mark_awaiting_scores(uuid,uuid) from public,anon,authenticated;
grant execute on function public.arcade_duel_mark_awaiting_scores(uuid,uuid) to service_role;

CREATE OR REPLACE FUNCTION public.arcade_duel_finalize_verified(p_duel_id uuid, p_challenger_score bigint, p_opponent_score bigint, p_operator_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d public.arcade_duels%rowtype;opp text;winner text;detail text;
begin
 if p_operator_id is null or not public.arcade_operator_is_active_admin(p_operator_id) then raise exception 'Operator required' using errcode='42501';end if;
 if p_challenger_score is null or p_opponent_score is null or p_challenger_score<0 or p_opponent_score<0 then return jsonb_build_object('ok',false,'reason','invalid-scores');end if;
 select * into d from public.arcade_duels where id=p_duel_id for update;
 if not found or d.status not in ('accepted','awaiting_scores') then return jsonb_build_object('ok',false,'reason','not-accepted');end if;
 -- The deadline limits submissions; both verified scores can end the Duel early.
 select iscored_handle into opp from arcade_private.player_pass_players where id=d.opponent_player_id;
 if opp is null then return jsonb_build_object('ok',false,'reason','missing-player');end if;
 winner:=case when p_challenger_score>p_opponent_score then d.challenger_name when p_opponent_score>p_challenger_score then opp else null end;
 detail:=case when winner is null then 'IT IS A TIE!' else winner||' WINS THE DUEL!' end||' '||d.challenger_name||' '||to_char(p_challenger_score,'FM999,999,999,999,999')||' — '||opp||' '||to_char(p_opponent_score,'FM999,999,999,999,999')||' • '||d.game_name;
 insert into public.arcade_duel_public_events(event_key,duel_id,event_type,challenger_name,opponent_name,game_name,winner_name,result_detail,challenger_score,opponent_score,resolution_type)
 values('duel-public:'||d.id::text||':completed',d.id,'completed',d.challenger_name,opp,d.game_name,winner,detail,p_challenger_score,p_opponent_score,'played')
 on conflict(duel_id,event_type) do nothing;
 update public.arcade_duels set status='resolved' where id=d.id;
 return jsonb_build_object('ok',true,'winner',winner,'detail',detail);
end $function$
;
revoke all on function public.arcade_duel_finalize_verified(uuid,bigint,bigint,uuid) from public,anon,authenticated;
grant execute on function public.arcade_duel_finalize_verified(uuid,bigint,bigint,uuid) to service_role;

create or replace function public.arcade_duel_finalize_no_show(
 p_duel_id uuid,p_challenger_score bigint,p_opponent_score bigint,
 p_challenger_score_id text,p_opponent_score_id text,p_operator_id uuid,p_queue_confirmed boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d public.arcade_duels%rowtype; opp text; winner text; detail text; kind text;
begin
 if p_operator_id is null or not public.arcade_operator_is_active_admin(p_operator_id) then
  raise exception 'Operator required' using errcode='42501';
 end if;
 if p_queue_confirmed is distinct from true then return jsonb_build_object('ok',false,'reason','queue-review-required'); end if;
 if (p_challenger_score is not null and p_opponent_score is not null)
 or (p_challenger_score is not null and p_challenger_score<0)
 or (p_opponent_score is not null and p_opponent_score<0)
 or (p_challenger_score is null)<>(p_challenger_score_id is null)
 or (p_opponent_score is null)<>(p_opponent_score_id is null)
 or (p_challenger_score_id is not null and p_challenger_score_id !~ '^[0-9]+$')
 or (p_opponent_score_id is not null and p_opponent_score_id !~ '^[0-9]+$') then
  return jsonb_build_object('ok',false,'reason','invalid-score-evidence');
 end if;
 select * into d from public.arcade_duels where id=p_duel_id for update;
 if not found or d.status not in ('accepted','awaiting_scores') then return jsonb_build_object('ok',false,'reason','not-open'); end if;
 if now()<d.score_deadline then return jsonb_build_object('ok',false,'reason','before-cutoff'); end if;
 select iscored_handle into opp from arcade_private.player_pass_players where id=d.opponent_player_id;
 if opp is null then return jsonb_build_object('ok',false,'reason','missing-player'); end if;
 if p_challenger_score is null and p_opponent_score is null then
  kind:='double_no_show'; winner:=null;
  detail:='DOUBLE GHOSTED! '||d.challenger_name||' and '||opp||' both missed the Duel at '||d.game_name||'. No winner.';
 elsif p_challenger_score is null then
  kind:='challenger_no_show'; winner:=opp;
  detail:=opp||' BEATS THE GHOST! '||d.challenger_name||' did not submit a qualifying score at '||d.game_name||'. '||opp||': '||to_char(p_opponent_score,'FM999,999,999,999,999')||'.';
 else
  kind:='opponent_no_show'; winner:=d.challenger_name;
  detail:=d.challenger_name||' BEATS THE GHOST! '||opp||' did not submit a qualifying score at '||d.game_name||'. '||d.challenger_name||': '||to_char(p_challenger_score,'FM999,999,999,999,999')||'.';
 end if;
 insert into arcade_private.duel_cutoff_reviews(duel_id,reviewed_by,challenger_score_id,opponent_score_id,resolution_type)
 values(d.id,p_operator_id,p_challenger_score_id,p_opponent_score_id,kind);
 insert into public.arcade_duel_public_events(event_key,duel_id,event_type,challenger_name,opponent_name,game_name,winner_name,result_detail,challenger_score,opponent_score,resolution_type)
 values('duel-public:'||d.id::text||':completed',d.id,'completed',d.challenger_name,opp,d.game_name,winner,detail,p_challenger_score,p_opponent_score,kind);
 update public.arcade_duels set status='resolved' where id=d.id;
 return jsonb_build_object('ok',true,'winner',winner,'detail',detail,'resolution_type',kind);
end $$;
revoke all on function public.arcade_duel_finalize_no_show(uuid,bigint,bigint,text,text,uuid,boolean) from public,anon,authenticated;
grant execute on function public.arcade_duel_finalize_no_show(uuid,bigint,bigint,text,text,uuid,boolean) to service_role;

select cron.schedule('arcade-duel-completion-every-minute','* * * * *',$job$
 select arcade_private.invoke_duel_completion(false)
 where exists(select 1 from public.arcade_duels where status in ('accepted','awaiting_scores'))
 or exists(select 1 from public.arcade_duel_public_events where event_type='completed' and push_delivered_at is null and (push_claimed_at is null or (push_claimed_at < now()-interval '5 minutes' and occurred_at > now()-interval '24 hours')));
$job$);