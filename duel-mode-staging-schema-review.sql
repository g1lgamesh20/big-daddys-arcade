-- REVIEW ONLY. Not applied to staging or production.
-- Duel Phase 2: staging Player Pass schema and guarded RPCs.
-- Requires public.arcade_test_player_pass_devices (staging).
-- Production deployment needs a separate identity migration and review.
begin;

create table if not exists public.arcade_duels (
 id uuid primary key default gen_random_uuid(),
 challenger_user_id uuid not null references auth.users(id),
 opponent_user_id uuid not null references auth.users(id),
 challenger_name text not null check (length(challenger_name) between 1 and 24),
 game_id bigint not null check (game_id > 0),
 game_name text not null check (length(game_name) between 1 and 160),
 target_thursday date not null,
 response_deadline timestamptz not null,
 score_deadline timestamptz not null,
 status text not null default 'pending'
  check (status in ('pending','accepted','declined','expired','awaiting_scores','resolved','void')),
 created_at timestamptz not null default now(),
 responded_at timestamptz,
 constraint arcade_duels_different_players check (challenger_user_id <> opponent_user_id),
 constraint arcade_duels_deadline_order check (response_deadline < score_deadline),
 constraint arcade_duels_thursday check (extract(isodow from target_thursday)=4)
);
create index if not exists arcade_duels_opponent_pending_idx
 on public.arcade_duels(opponent_user_id,created_at desc) where status='pending';
alter table public.arcade_duels enable row level security;
revoke all on public.arcade_duels from public,anon,authenticated;

-- SECURITY DEFINER is limited to two explicit entry points. Both authenticate
-- the caller by auth.uid() and active, nonrevoked Player Pass device.
-- Do not grant direct table access; do not accept a caller-supplied user id.
create or replace function public.arcade_duel_my_pending()
returns table (
 id uuid, status text, challenger_name text, game_name text,
 accept_deadline timestamptz, score_deadline timestamptz
)
language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := (select auth.uid());
begin
 if v_user is null or not exists (
  select 1 from public.arcade_test_player_pass_devices d
  where d.user_id=v_user and d.active is true and d.revoked_at is null
 ) then
  raise exception 'verified Player Pass required' using errcode='42501';
 end if;
 return query
 select d.id,d.status,d.challenger_name,d.game_name,
        d.response_deadline,d.score_deadline
 from public.arcade_duels d
 where d.opponent_user_id=v_user and d.status='pending'
   and d.response_deadline>now() and d.score_deadline>now()
 order by d.created_at asc limit 25;
end;
$$;

create or replace function public.arcade_duel_respond(
 p_challenge_id uuid, p_decision text
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := (select auth.uid());
declare v_updated uuid;
begin
 if v_user is null or not exists (
  select 1 from public.arcade_test_player_pass_devices d
  where d.user_id=v_user and d.active is true and d.revoked_at is null
 ) then
  raise exception 'verified Player Pass required' using errcode='42501';
 end if;
 if p_challenge_id is null or p_decision is null or p_decision not in ('accept','decline') then
  return jsonb_build_object('ok',false);
 end if;
 update public.arcade_duels d
 set status=case when p_decision='accept' then 'accepted' else 'declined' end,
     responded_at=now()
 where d.id=p_challenge_id and d.opponent_user_id=v_user
   and d.status='pending' and now()<d.response_deadline
   and now()<d.score_deadline
 returning d.id into v_updated;
 return jsonb_build_object('ok',v_updated is not null);
end;
$$;

revoke all on function public.arcade_duel_my_pending() from public,anon,authenticated;
revoke all on function public.arcade_duel_respond(uuid,text) from public,anon,authenticated;
grant execute on function public.arcade_duel_my_pending() to authenticated;
grant execute on function public.arcade_duel_respond(uuid,text) to authenticated;
commit;

-- TEST PLAN (do not run against real player records):
-- 1. Anonymous calls to both RPCs denied.
-- 2. Authenticated user without active Player Pass denied.
-- 3. Verified challenger cannot list or respond to opponent's Duel.
-- 4. Verified opponent sees only own pending unexpired Duels.
-- 5. Accept/decline updates one row atomically; repeat action fails.
-- 6. At/after 21:00 Eastern response deadline fails.
-- 7. Direct select/update/insert on table denied to client roles.
-- 8. Revoked Player Pass cannot read or respond.
-- 9. Verify DST Thursday date and 9 PM ET calculation at issuance.
-- 10. Confirm RLS and function privileges with database advisors.
-- Deferred: challenge issuance, proof/score verification, notifications,
-- Chicken fair-notice safeguards, badge settlement, dispute handling.
