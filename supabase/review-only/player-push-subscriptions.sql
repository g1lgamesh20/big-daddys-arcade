-- REVIEW ONLY: do not apply until OneSignal identity and revocation tests pass.
-- Private schema; never grant client roles direct table access.
create table if not exists arcade_private.player_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references arcade_private.player_pass_devices(id) on delete cascade,
  subscription_id text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revoked_at timestamptz,
  constraint subscription_id_shape check (length(subscription_id) between 8 and 200)
);
create index if not exists player_push_active_device_idx
  on arcade_private.player_push_subscriptions(device_id) where revoked_at is null;
alter table arcade_private.player_push_subscriptions enable row level security;
revoke all on arcade_private.player_push_subscriptions from anon, authenticated, public;
-- Edge Function must resolve device_id from a verified auth user, never client input.
-- A unique subscription_id ensures it cannot be bound to two accounts concurrently.
-- Unbinding, reactivation, device revocation and OneSignal logout need integration tests.
