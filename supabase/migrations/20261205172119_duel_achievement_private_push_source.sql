create or replace function public.arcade_duel_achievement_push_source(p_cutoff timestamptz)
returns table(id text,type text,player text,date text,verified_at timestamptz)
language sql stable security definer set search_path = ''
as $$
 select a.kind||':'||p.iscored_handle,a.kind,p.iscored_handle,
 to_char(a.occurred_at at time zone 'America/New_York','YYYY-MM-DD'),a.occurred_at
 from arcade_private.duel_achievement_awards a join arcade_private.player_pass_players p on p.id=a.player_id
 where p_cutoff is not null and a.occurred_at >= greatest(p_cutoff,'2026-12-05T17:20:15Z'::timestamptz)
 and a.occurred_at <= now()
 and a.kind in ('duel_issue','duel_answer','duel_first_blood','duel_roll','duel_undefeated','duel_revenge','duel_wrong_guy','duel_seasoned','duel_chicken_no_more','duel_ghost_return','duel_five_wins','duel_25_wins','duel_50_wins','duel_25_plays','duel_50_plays')
 order by a.occurred_at,a.kind,p.iscored_handle;
$$;
revoke all on function public.arcade_duel_achievement_push_source(timestamptz) from public,anon,authenticated;
grant execute on function public.arcade_duel_achievement_push_source(timestamptz) to service_role;
