-- REVIEW ONLY: private Player Pass -> OneSignal subscription registry.
-- Do not apply to production until endpoint, revocation and recipient-isolation
-- tests are reviewed. This does not enable notification sending.
-- The schema must NOT be exposed through Supabase Data API.
-- Matches the existing staging table (UUID row id + unique subscription_id).
-- CREATE TABLE IF NOT EXISTS does not validate an existing table: inspect constraints first.
create table if not exists arcade_private.player_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references arcade_private.player_pass_devices(id) on delete cascade,
  subscription_id text not null unique constraint subscription_id_shape check (length(subscription_id) between 8 and 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index if not exists player_push_subscriptions_device_active_idx
  on arcade_private.player_push_subscriptions(device_id)
  where revoked_at is null;
alter table arcade_private.player_push_subscriptions enable row level security;
revoke all on table arcade_private.player_push_subscriptions from public, anon, authenticated;
-- No anon/authenticated policies. Only server-side service_role RPCs may access.
-- Confirm existing schema grants and default privileges before installation.
-- Follow with bind-rpc.sql and targets-rpc.sql in a reviewed transaction.

-- Server-side revocation: a revoked Player Pass must never retain an active
-- subscription, even if its browser is offline or its token has expired.
create or replace function arcade_private.revoke_player_push_on_device_revocation()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if old.revoked_at is null and new.revoked_at is not null then
    update arcade_private.player_push_subscriptions s
       set revoked_at=pg_catalog.now(), updated_at=pg_catalog.now()
     where s.device_id=new.id and s.revoked_at is null;
  end if;
  return new;
end;
$$;
revoke all on function arcade_private.revoke_player_push_on_device_revocation()
  from public, anon, authenticated;
drop trigger if exists player_push_revoke_device on arcade_private.player_pass_devices;
create trigger player_push_revoke_device
  after update of revoked_at on arcade_private.player_pass_devices
  for each row execute function arcade_private.revoke_player_push_on_device_revocation();
-- The recipient RPC additionally filters revoked devices at read time.
