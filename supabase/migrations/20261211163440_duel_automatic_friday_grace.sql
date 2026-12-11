ALTER TABLE arcade_private.duel_cutoff_reviews ALTER COLUMN reviewed_by DROP NOT NULL, ADD COLUMN resolution_source text NOT NULL DEFAULT 'operator_review' CHECK (resolution_source IN ('operator_review','automatic_grace_expired'));
CREATE OR REPLACE FUNCTION public.arcade_duel_finalize_no_show_automatic(p_duel_id uuid, p_challenger_score bigint, p_opponent_score bigint, p_challenger_score_id text, p_opponent_score_id text, p_operator_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d public.arcade_duels%rowtype; opp text; winner text; detail text; kind text;
begin
 if p_operator_id is null or not public.arcade_operator_is_active_admin(p_operator_id) then
  raise exception 'Operator required' using errcode='42501';
 end if;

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
 if now()<((date_trunc('day',d.score_deadline at time zone 'America/New_York')+interval '9 hours') at time zone 'America/New_York') or now()<d.score_deadline then return jsonb_build_object('ok',false,'reason','before-cutoff'); end if;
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
 insert into arcade_private.duel_cutoff_reviews(duel_id,reviewed_by,challenger_score_id,opponent_score_id,resolution_type,resolution_source)
 values(d.id,null,p_challenger_score_id,p_opponent_score_id,kind,'automatic_grace_expired');
 insert into public.arcade_duel_public_events(event_key,duel_id,event_type,challenger_name,opponent_name,game_name,winner_name,result_detail,challenger_score,opponent_score,resolution_type)
 values('duel-public:'||d.id::text||':completed',d.id,'completed',d.challenger_name,opp,d.game_name,winner,detail,p_challenger_score,p_opponent_score,kind);
 update public.arcade_duels set status='resolved' where id=d.id;
 return jsonb_build_object('ok',true,'winner',winner,'detail',detail,'resolution_type',kind);
end $function$;

REVOKE ALL ON FUNCTION public.arcade_duel_finalize_no_show_automatic(uuid,bigint,bigint,text,text,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.arcade_duel_finalize_no_show_automatic(uuid,bigint,bigint,text,text,uuid) TO service_role;
