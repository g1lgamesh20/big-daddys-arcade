-- Proposed deployment prerequisite. REVIEW ONLY; NOT applied to production.
-- A service-role Edge Function needs the canonical opponent handle even when
-- there is no "accepted" row in arcade_duel_public_events.
create or replace function public.arcade_duel_operator_evidence_identity(
  p_duel_id uuid, p_operator_id uuid
)
returns table (
  challenger_name text,
  opponent_handle text,
  game_id bigint,
  created_at timestamptz,
  score_deadline timestamptz,
  status text
)
language plpgsql security definer
set search_path = ''
as $$
begin
  if p_operator_id is null
    or not public.arcade_operator_is_active_admin(p_operator_id) then
    raise exception 'Operator required' using errcode = '42501';
  end if;
  return query
    select d.challenger_name::text, p.iscored_handle::text,
           d.game_id::bigint, d.created_at, d.score_deadline, d.status::text
    from public.arcade_duels d
    join arcade_private.player_pass_players p on p.id = d.opponent_player_id
    where d.id = p_duel_id;
end;
$$;
revoke all on function public.arcade_duel_operator_evidence_identity(uuid,uuid) from public, anon, authenticated;
grant execute on function public.arcade_duel_operator_evidence_identity(uuid,uuid) to service_role;
