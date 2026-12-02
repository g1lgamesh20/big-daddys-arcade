-- REVIEW ONLY. Install only with the subscription registry.
-- Resolve recipient IDs on the server, never from a browser request.
create or replace function public.arcade_personal_push_targets(p_player_id uuid)
returns table(subscription_id text)
language sql security definer set search_path = ''
as $$
  select distinct s.subscription_id
  from arcade_private.player_pass_devices d
  join arcade_private.player_push_subscriptions s on s.device_id=d.id
  join arcade_private.player_pass_players p on p.id=d.player_id
  where p.id=p_player_id
    and d.auth_user_id is not null
    and d.revoked_at is null
    and s.revoked_at is null
$$;
revoke all on function public.arcade_personal_push_targets(uuid)
  from public,anon,authenticated;
grant execute on function public.arcade_personal_push_targets(uuid)
  to service_role;
