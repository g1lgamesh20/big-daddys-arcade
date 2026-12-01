-- REVIEW ONLY: additive private push challenge schema. Never expose to anon/authenticated.
-- Ownership is proven by receiving a short-lived, single-use challenge via the
-- actual OneSignal subscription and completing it while signed in to Player Pass.
-- Subscription UUID knowledge alone is insufficient.
create table if not exists arcade_private.player_push_challenges (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null,
  device_id uuid not null references arcade_private.player_pass_devices(id) on delete cascade,
  subscription_id text not null,
  challenge_digest text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '5 minutes'),
  consumed_at timestamptz,
  attempts integer not null default 0,
  constraint push_challenge_subscription_format check (length(subscription_id) between 8 and 200),
  constraint push_challenge_attempts_check check (attempts between 0 and 5)
);
create index if not exists push_challenges_pending_idx
  on arcade_private.player_push_challenges(auth_user_id, created_at desc)
  where consumed_at is null;
alter table arcade_private.player_push_challenges enable row level security;
revoke all on arcade_private.player_push_challenges from anon, authenticated, public;

-- A binding can be activated only after a valid challenge is completed.
-- Server should perform the proof and the binding in one transaction; no
-- independent upsert based on subscription_id should ever be exposed.
