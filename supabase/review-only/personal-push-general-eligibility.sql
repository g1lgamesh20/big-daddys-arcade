-- Production applied 2026-12-02: general Player Pass push eligibility.
-- The production player-push-bind Edge Function already calls this RPC.
-- Keep its service-role-only access; no client can call it directly.
-- A player is eligible only while an authenticated Player Pass device is active.
create or replace function public.arcade_personal_push_pilot_eligible(p_auth_user_id uuid)
returns boolean language sql security definer set search_path = ''
as $$
  select exists (
    select 1 from arcade_private.player_pass_devices d
    join arcade_private.player_pass_players p on p.id=d.player_id
    where d.auth_user_id=p_auth_user_id and d.revoked_at is null
  );
$$;
revoke all on function public.arcade_personal_push_pilot_eligible(uuid)
  from public, anon, authenticated;
grant execute on function public.arcade_personal_push_pilot_eligible(uuid)
  to service_role;
