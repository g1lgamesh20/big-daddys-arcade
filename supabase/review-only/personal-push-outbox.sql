-- REVIEW ONLY. Do not apply to production until the personal-push sender is ready.
-- Event IDs must be created from verified source rows, never browser requests.
create table if not exists arcade_private.personal_push_outbox (
  id bigint generated always as identity primary key,
  event_key text not null,
  recipient_player_id uuid not null references arcade_private.player_pass_players(id),
  kind text not null check (kind in ('achievement','medal_trash_talk','medal_props')),
  score_id bigint,
  title text not null,
  body text not null,
  target_url text not null,
  occurred_at timestamptz not null,
  due_at timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending','reserved','sent','failed','suppressed')),
  attempt_count integer not null default 0,
  reserved_at timestamptz,
  sent_at timestamptz,
  provider_notification_id text,
  last_error text,
  created_at timestamptz not null default now(),
  constraint personal_push_outbox_event_unique unique (event_key, recipient_player_id),
  constraint personal_push_outbox_medal_score check
    (kind = 'achievement' or score_id is not null)
);
create index if not exists personal_push_outbox_due_idx
  on arcade_private.personal_push_outbox(due_at,id) where status = 'pending';
create index if not exists personal_push_outbox_recipient_idx
  on arcade_private.personal_push_outbox(recipient_player_id,kind,occurred_at);
alter table arcade_private.personal_push_outbox enable row level security;
revoke all on arcade_private.personal_push_outbox from anon, authenticated, public;
-- Sender must resolve only active, non-revoked Player Pass devices joined
-- to non-revoked subscriptions. No client-supplied recipient or event body.
-- Seed the first observed event cursor at activation: no historical replay.
-- A reserved notification needs explicit retry policy to prevent duplicate sends.
-- Props digest: group by recipient across a 2-hour due window, send one
-- OneSignal message, then atomically mark all included event keys delivered.
