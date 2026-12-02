-- REVIEW ONLY. Service-role-only exact Player Pass identity lookup.
-- Avoid exposing arcade_private through PostgREST; no browser grants.
create or replace function public.arcade_personal_push_medal_owner(
 p_handle text
) returns table(player_id uuid, iscored_handle text)
language sql security definer set search_path = ''
as $$
 select p.id,p.iscored_handle
 from arcade_private.player_pass_players p
 where p_handle is not null
   and p_handle ~ '^[A-Z0-9 ]{1,24}$'
   and p.iscored_handle=p_handle
 limit 2;
$$;
revoke all on function public.arcade_personal_push_medal_owner(text)
 from public,anon,authenticated;
grant execute on function public.arcade_personal_push_medal_owner(text)
 to service_role;
