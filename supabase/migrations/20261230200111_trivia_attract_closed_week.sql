-- Read-only seven-day Attract Mode history. No current/future quiz or personal data.
create or replace function public.arcade_trivia_closed_week()
returns jsonb
language sql
stable
set search_path to ''
as $function$
with clock as (
  select (statement_timestamp() at time zone 'America/New_York')::date today,
         statement_timestamp() now_at
), bounds as (
  select today, now_at, ((today+1)::timestamp at time zone 'America/New_York') valid_until from clock
), reveal as (
  select distinct on (d.question_id) d.day, q.prompt, q.options[q.correct_option] answer, q.explanation fact
  from bounds b
  join arcade_private.trivia_days d on d.day >= b.today-7 and d.day < b.today
  join arcade_private.trivia_questions q on q.id=d.question_id
  cross join arcade_private.trivia_config c
  where c.singleton and c.enabled and q.enabled
    and (select count(*) from arcade_private.trivia_questions where enabled)>=c.minimum_launch_questions
    and exists(select 1 from arcade_private.trivia_attempts a where a.day=d.day)
    and not exists(select 1 from arcade_private.trivia_days active where active.day>=b.today and active.question_id=d.question_id)
    -- If today has not yet been assigned, the selector prefers unseen and then
    -- least-recently-used questions. Require an enabled alternative older than
    -- the entire replay window, so no replayed question can become today's quiz.
    and (
      exists(select 1 from arcade_private.trivia_days active where active.day=b.today)
      or exists(
        select 1 from arcade_private.trivia_questions alt
        where alt.enabled
          and not exists(select 1 from arcade_private.trivia_days used where used.question_id=alt.id and used.day>=b.today-7)
      )
    )
  order by d.question_id,d.day desc
), items as (
  select jsonb_agg(jsonb_build_object('day',day,'prompt',prompt,'answer',answer,'fact',fact) order by day desc) entries from reveal
)
select case when i.entries is null then jsonb_build_object('state','empty')
  else jsonb_build_object('state','closed_week','items',i.entries,'server_now',b.now_at,'valid_until',b.valid_until)
  end from bounds b cross join items i;
$function$;
revoke all on function public.arcade_trivia_closed_week() from public, anon, authenticated;
grant execute on function public.arcade_trivia_closed_week() to service_role;
