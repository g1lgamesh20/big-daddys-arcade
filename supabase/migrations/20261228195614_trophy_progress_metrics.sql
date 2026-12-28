-- Only the existing server-side service role can read these aggregate metrics.
-- No player identifiers beyond the handles or question/score details leave the RPC.
begin;
grant select (id,challenger_player_id,opponent_player_id,status) on public.arcade_duels to service_role;
grant select (duel_id,event_type,resolution_type,challenger_score,opponent_score,occurred_at) on public.arcade_duel_public_events to service_role;
grant select (duel_id,resolution_type) on arcade_private.duel_cutoff_reviews to service_role;
create or replace function public.arcade_trophy_progress_metrics()
returns table(player text, duel_wins bigint, duel_plays bigint, duel_streak bigint, trivia_correct bigint, trivia_streak bigint, trivia_attendance bigint)
language sql stable security invoker set search_path='' as $$
 with completed as (
   select d.id, d.challenger_player_id, d.opponent_player_id,e.occurred_at,e.challenger_score,e.opponent_score
   from public.arcade_duels d join public.arcade_duel_public_events e on e.duel_id=d.id and e.event_type='completed'
   where d.status='resolved' and (
     (e.resolution_type='played' and e.challenger_score is not null and e.opponent_score is not null)
     or (e.resolution_type in ('challenger_no_show','opponent_no_show','double_no_show')
         and exists(select 1 from arcade_private.duel_cutoff_reviews r where r.duel_id=d.id and r.resolution_type=e.resolution_type))
   )
 ), played as (
   select c.id,c.occurred_at,v.player_id,v.score,
     (v.score is not null and (v.other_score is null or v.score>v.other_score)) as won
   from completed c cross join lateral(values(c.challenger_player_id,c.challenger_score,c.opponent_score),(c.opponent_player_id,c.opponent_score,c.challenger_score)) v(player_id,score,other_score)
 ), seq as (
   select *,count(*) filter(where not won) over(partition by player_id order by occurred_at,id rows unbounded preceding) as breaks from played
 ), runs as (
   select player_id,breaks,count(*) filter(where won) as n from seq group by player_id,breaks
 ), duel as (
   select player_id,count(*) filter(where won) wins,count(*) filter(where score is not null) plays,
   (select coalesce(max(n),0) from runs r where r.player_id=p.player_id) streak from played p group by player_id
 ), valid_attempts as (
   select player_id,day,correct from arcade_private.trivia_attempts
   where selected is not null and correct is not null and answered_at < deadline and day <= (now() at time zone 'America/New_York')::date
 ), trivia_runs as (
   select player_id,day-(row_number() over(partition by player_id order by day))::integer grp from valid_attempts where correct
 ), attendance_runs as (
   select player_id,day-(row_number() over(partition by player_id order by day))::integer grp from valid_attempts
 ), correct_best as (
   select player_id,max(n) best from (select player_id,grp,count(*) n from trivia_runs group by player_id,grp) r group by player_id
 ), attendance_best as (
   select player_id,max(n) best from (select player_id,grp,count(*) n from attendance_runs group by player_id,grp) r group by player_id
 ), trivia as (
   select player_id,count(*) filter(where correct) correct from valid_attempts group by player_id
 )
 select p.iscored_handle,coalesce(d.wins,0),coalesce(d.plays,0),coalesce(d.streak,0),coalesce(t.correct,0),coalesce(c.best,0),coalesce(a.best,0)
 from arcade_private.player_pass_players p
 left join duel d on d.player_id=p.id
 left join trivia t on t.player_id=p.id
 left join correct_best c on c.player_id=p.id
 left join attendance_best a on a.player_id=p.id
 where d.player_id is not null or t.player_id is not null
 order by p.iscored_handle;
$$;
revoke all on function public.arcade_trophy_progress_metrics() from public, anon, authenticated;
grant execute on function public.arcade_trophy_progress_metrics() to service_role;
commit;
