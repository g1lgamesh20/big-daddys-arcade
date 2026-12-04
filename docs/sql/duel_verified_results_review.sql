-- REVIEW ONLY — NOT APPLIED TO PRODUCTION OR STAGING.
-- Duel terminal result audit table. This is an additive design draft.
-- Deployment requires a trusted approved-evidence ingestion mechanism and
-- an atomic service-only finalization RPC, neither included in this file.
--
-- The existing public events table is not a sufficient evidence ledger.
-- Keep this private: no client read/write grants.
create schema if not exists arcade_private;

create table if not exists arcade_private.duel_verified_results (
  duel_id uuid primary key references public.arcade_duels(id) on delete restrict,
  result_status text not null check (result_status in ('completed', 'expired')),
  result_reason text not null check (
    result_reason in ('both-verified', 'ghost', 'no-submissions')),
  winner_player_id uuid null,
  challenger_score_id text null,
  opponent_score_id text null,
  challenger_score bigint null check (challenger_score >= 0),
  opponent_score bigint null check (opponent_score >= 0),
  challenger_submitted_at timestamptz null,
  opponent_submitted_at timestamptz null,
  finalized_at timestamptz not null default now(),
  evidence_digest text null,
  constraint duel_result_challenger_evidence_consistent check (
    (challenger_score_id is null and challenger_score is null and challenger_submitted_at is null)
    or
    (challenger_score_id is not null and challenger_score is not null and challenger_submitted_at is not null)
  ),
  constraint duel_result_opponent_evidence_consistent check (
    (opponent_score_id is null and opponent_score is null and opponent_submitted_at is null)
    or
    (opponent_score_id is not null and opponent_score is not null and opponent_submitted_at is not null)
  ),
  constraint duel_result_reason_consistent check (
    (result_reason = 'both-verified' and result_status = 'completed'
      and challenger_score_id is not null and opponent_score_id is not null)
    or
    (result_reason = 'ghost' and result_status = 'completed'
      and ((challenger_score_id is not null and opponent_score_id is null)
        or (challenger_score_id is null and opponent_score_id is not null)))
    or
    (result_reason = 'no-submissions' and result_status = 'expired'
      and challenger_score_id is null and opponent_score_id is null
      and winner_player_id is null)
  )
);

-- Explicitly deny browser roles even if future default privileges change.
revoke all on arcade_private.duel_verified_results from public, anon, authenticated;
alter table arcade_private.duel_verified_results enable row level security;
-- No permissive RLS policies. Server worker/service role only.
-- A subsequent migration must add trusted source FK(s) and transactionally
-- enforce winner identity, earliest score selection, and one outbox event.
