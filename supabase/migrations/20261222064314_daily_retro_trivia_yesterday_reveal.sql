-- Public Attract Mode may reveal exactly one closed Eastern day; the authenticated
-- trivia game and its answer bank remain private. Only the Edge service role can
-- invoke this parameterless RPC. No caller-supplied date, question ID or player.
create function public.arcade_trivia_yesterday() returns jsonb
language sql stable security invoker set search_path='' as $$
with clock as (
 select (statement_timestamp() at time zone 'America/New_York')::date today,
        statement_timestamp() now_at
), bounds as (
 select today, now_at, ((today+1)::timestamp at time zone 'America/New_York') valid_until
 from clock
), reveal as (
 select jsonb_build_object('state','yesterday','day',d.day,'prompt',q.prompt,
  'answer',q.options[q.correct_option],'fact',q.explanation,
  'server_now',b.now_at,'valid_until',b.valid_until) payload
 from bounds b
 join arcade_private.trivia_days d on d.day=b.today-1
 join arcade_private.trivia_questions q on q.id=d.question_id
 cross join arcade_private.trivia_config c
 where c.singleton and c.enabled and q.enabled
  and (select count(*) from arcade_private.trivia_questions where enabled)>=c.minimum_launch_questions
  and exists(select 1 from arcade_private.trivia_attempts a where a.day=d.day)
  -- Even if the assignment policy changes, never publish a currently reused question.
  and not exists(select 1 from arcade_private.trivia_days active where active.day=b.today and active.question_id=d.question_id)
  -- If today's question has not yet been chosen, the existing selector uses unseen
  -- or least-recently-used first; at least one eligible older alternative must exist.
  and (exists(select 1 from arcade_private.trivia_days active where active.day=b.today)
    or exists(select 1 from arcade_private.trivia_questions alt where alt.enabled and alt.id<>q.id
     and not exists(select 1 from arcade_private.trivia_days used where used.question_id=alt.id and used.day>=d.day)))
)
select coalesce((select payload from reveal),jsonb_build_object('state','empty'));
$$;
revoke all on function public.arcade_trivia_yesterday() from public,anon,authenticated;
grant execute on function public.arcade_trivia_yesterday() to service_role;
