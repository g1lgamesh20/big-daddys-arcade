-- New attempts have a 25-second deadline; existing rows are unchanged.
ALTER TABLE arcade_private.trivia_attempts DROP CONSTRAINT trivia_attempts_check,
 ADD CONSTRAINT trivia_attempts_check CHECK (deadline > started_at AND deadline <= started_at + interval '25 seconds');
CREATE OR REPLACE FUNCTION public.arcade_trivia_action(p_auth_user uuid, p_action text, p_day date DEFAULT NULL::date, p_choice integer DEFAULT NULL::integer, p_github_verified boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 v_player uuid; v_handle text; v_admin boolean; v_now timestamptz;
 v_day date; v_next timestamptz; v_q arcade_private.trivia_questions%rowtype;
 v_attempt arcade_private.trivia_attempts%rowtype;
 v_enabled boolean; v_min integer; v_target text;
 v_total integer; v_unused integer; v_count integer; v_classic integer;
 v_order integer[]; v_result jsonb; v_options jsonb;
begin
 select d.player_id,p.iscored_handle,
   (p_github_verified is true and exists(select 1 from arcade_private.player_pass_admins a
          where a.player_id=p.id and a.revoked_at is null and p.iscored_handle='DON'))
 into v_player,v_handle,v_admin
 from arcade_private.player_pass_devices d join arcade_private.player_pass_players p on p.id=d.player_id
 where d.auth_user_id=p_auth_user and d.revoked_at is null limit 1;
 if v_player is null then return jsonb_build_object('state','pass_required'); end if;
 if p_action not in ('status','start','answer','leaderboard','stock') then return jsonb_build_object('state','invalid'); end if;
 select enabled,minimum_launch_questions into v_enabled,v_min from arcade_private.trivia_config where singleton;
 if p_action='stock' then
   if not v_admin then return jsonb_build_object('state','forbidden');end if;
   select count(*) into v_total from arcade_private.trivia_questions where enabled;
   select count(*) into v_unused from arcade_private.trivia_questions q where q.enabled and not exists (select 1 from arcade_private.trivia_days d where d.question_id=q.id);
   return jsonb_build_object('state','stock','enabled',v_enabled,'total',v_total,'unused',v_unused,'low_stock',v_unused<=60,'minimum_launch',v_min);
 end if;
 if not v_enabled then return jsonb_build_object('state','disabled');end if;
 if (select count(*) from arcade_private.trivia_questions where enabled)<v_min then return jsonb_build_object('state','bank_not_ready');end if;
 v_now:=clock_timestamp();v_day:=(v_now at time zone 'America/New_York')::date;
 v_next:=((v_day+1)::timestamp at time zone 'America/New_York');
 if p_action='leaderboard' then
   with resolved as (
      select player_id, day, coalesce(correct,false) correct
      from arcade_private.trivia_attempts
      where answered_at is not null or deadline<=v_now
   ), runs as (
      select player_id,day,day-(row_number() over(partition by player_id order by day))::integer as grp
      from resolved where correct
   ), streaks as (
      select player_id,max(n) best from (select player_id,grp,count(*) n from runs group by player_id,grp) r group by player_id
   ), totals as (
      select player_id,count(*) attempts,count(*) filter(where correct) correct from resolved group by player_id
   )
   select coalesce(jsonb_agg(jsonb_build_object('player',p.iscored_handle,'attempts',t.attempts,'correct',t.correct,'longest_streak',coalesce(s.best,0)) order by t.correct desc,p.iscored_handle),'[]'::jsonb) into v_result
   from totals t join arcade_private.player_pass_players p on p.id=t.player_id left join streaks s on s.player_id=t.player_id;
   return jsonb_build_object('state','leaderboard','players',v_result);
 end if;
 -- Serialize assignment for a day and actions across devices; no duplicate tries.
 perform pg_advisory_xact_lock(8124761, v_day-date '2000-01-01');
 v_now:=clock_timestamp();
 if (v_now at time zone 'America/New_York')::date<>v_day then return jsonb_build_object('state','day_changed');end if;
 if p_action='answer' and (p_day is distinct from v_day or p_choice is null or p_choice not between 1 and 4) then return jsonb_build_object('state','invalid');end if;
 select * into v_attempt from arcade_private.trivia_attempts where day=v_day and player_id=v_player;
 if not found then
   if p_action='answer' then return jsonb_build_object('state','not_started');end if;
   if p_action='status' then return jsonb_build_object('state','ready','day',v_day);end if;
   if v_next-v_now<interval '25 seconds' then return jsonb_build_object('state','day_ending');end if;
   select q.* into v_q from arcade_private.trivia_days d join arcade_private.trivia_questions q on q.id=d.question_id where d.day=v_day;
   if not found then
      select count(*),count(*) filter(where q.era='classic') into v_count,v_classic from arcade_private.trivia_days d join arcade_private.trivia_questions q on q.id=d.question_id;
      v_target:=case when (v_classic+1)*100<=85*(v_count+1)+50 then 'classic' else 'modern' end;
      -- Prefer entirely unseen questions. Once exhausted, least recently used
      -- questions rotate back in; no immediate repeats when alternatives exist.
      select q.* into v_q from arcade_private.trivia_questions q
      left join lateral (select max(d.day) last_day from arcade_private.trivia_days d where d.question_id=q.id) history on true
      where q.enabled
      order by (history.last_day is not null), case when history.last_day is null then (q.era<>v_target)::integer else 0 end,
               history.last_day nulls first, random()
      limit 1;
      if not found then return jsonb_build_object('state','bank_empty');end if;
      insert into arcade_private.trivia_days(day,question_id) values(v_day,v_q.id);
   end if;
   select array_agg(i order by random()) into v_order from generate_series(1,4) i;
   v_now:=clock_timestamp();
   if v_next-v_now<interval '25 seconds' then return jsonb_build_object('state','day_ending');end if;
   insert into arcade_private.trivia_attempts(day,player_id,started_at,deadline,choice_order)
   values(v_day,v_player,v_now,v_now+interval '25 seconds',v_order) returning * into v_attempt;
 else
   select q.* into strict v_q from arcade_private.trivia_days d join arcade_private.trivia_questions q on q.id=d.question_id where d.day=v_day;
 end if;
 v_now:=clock_timestamp();
 if v_attempt.answered_at is null and v_now>=v_attempt.deadline then
   update arcade_private.trivia_attempts set answered_at=v_now,correct=false where day=v_day and player_id=v_player returning * into v_attempt;
 elsif v_attempt.answered_at is null and p_action='answer' then
   update arcade_private.trivia_attempts set answered_at=v_now,selected=p_choice,correct=(v_attempt.choice_order[p_choice]=v_q.correct_option)
   where day=v_day and player_id=v_player returning * into v_attempt;
 end if;
 select jsonb_agg(v_q.options[i] order by ord) into v_options from unnest(v_attempt.choice_order) with ordinality as x(i,ord);
 if v_attempt.answered_at is not null then
   return jsonb_build_object('state','finished','day',v_day,'prompt',v_q.prompt,'choices',v_options,'selected',v_attempt.selected,
     'correct',v_attempt.correct,'correct_choice',array_position(v_attempt.choice_order,v_q.correct_option),'explanation',v_q.explanation,'source',v_q.source_url);
 end if;
 return jsonb_build_object('state','playing','day',v_day,'prompt',v_q.prompt,'category',v_q.category,'choices',v_options,'deadline',v_attempt.deadline,'server_now',clock_timestamp());
end;
$function$
;
