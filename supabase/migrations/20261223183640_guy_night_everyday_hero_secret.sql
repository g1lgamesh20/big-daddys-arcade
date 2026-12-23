-- Permanent, one-per-player trophy derived solely from the verified operator log.
-- Badge removal/reassignment is not a trophy revocation.
create function arcade_guy_night_badges_api.permanent_awards()
returns table(id text,type text,player text,date text,verified_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select 'secret_everyday_hero:'||p.iscored_handle,'secret_everyday_hero'::text,p.iscored_handle,
    to_char(min(a.acted_at) at time zone 'America/New_York','YYYY-MM-DD'),min(a.acted_at)
  from arcade_private.guy_night_badge_actions a
  join arcade_private.player_pass_players p on p.id=a.player_id
  where a.badge='hero' and a.action='issue'
  group by p.iscored_handle
  order by min(a.acted_at),p.iscored_handle;
$$;
revoke all on function arcade_guy_night_badges_api.permanent_awards() from public,anon,authenticated;
grant execute on function arcade_guy_night_badges_api.permanent_awards() to anon,authenticated;
create function public.arcade_guy_night_permanent_awards()
returns table(id text,type text,player text,date text,verified_at timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from arcade_guy_night_badges_api.permanent_awards(); $$;
revoke all on function public.arcade_guy_night_permanent_awards() from public,anon,authenticated;
grant execute on function public.arcade_guy_night_permanent_awards() to anon,authenticated;