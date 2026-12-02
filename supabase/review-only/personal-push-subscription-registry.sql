-- REVIEW ONLY: private Player Pass -> OneSignal subscription registry.
-- Do not apply to production until endpoint, revocation and recipient-isolation
-- tests are reviewed. This does not enable notification sending.
-- The schema must NOT be exposed through Supabase Data API.
create table if not exists arcade_private.player_push_subscriptions (
  device_id uuid not null references arcade_private.player_pass_devices(id) on delete cascade,
  subscription_id text primary key check (subscription_id ~ '^[a-zA-Z0-9-]{8,200}$'),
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
