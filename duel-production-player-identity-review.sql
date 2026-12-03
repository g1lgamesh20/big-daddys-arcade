-- REVIEW ONLY: DO NOT APPLY WITHOUT EXPLICIT APPROVAL.
-- Stable participant identity is arcade_private.player_pass_players.id.
-- Device auth_user_id is authentication only, never Duel recipient identity.
-- Fresh-schema proposal; incompatible with old auth.users-keyed staging tables.
create table if not exists public.arcade_duels (
 id uuid primary key default gen_random_uuid(),
 challenger_player_id uuid not null references arcade_private.player_pass_players(id),
 opponent_player_id uuid not null references arcade_private.player_pass_players(id),
 challenger_name text not null,
 game_id bigint not null,
 game_name text not null,
 target_thursday date not null,
 response_deadline timestamptz not null,
 score_deadline timestamptz not null,
 status text not null default 'pending'
  check(status in ('pending','accepted','declined','expired','awaiting_scores','resolved','void')),
 request_key uuid not null,
 created_at timestamptz not null default now(),
 responded_at timestamptz,
 constraint duel_different_players check(challenger_player_id<>opponent_player_id),
 constraint duel_deadline_order check(response_deadline<score_deadline),
 constraint duel_thursday check(extract(isodow from target_thursday)=4),
 unique(challenger_player_id,request_key)
);
create index if not exists arcade_duels_opponent_pending_idx
 on public.arcade_duels(opponent_player_id,created_at desc) where status='pending';
alter table public.arcade_duels enable row level security;
revoke all on public.arcade_duels from public,anon,authenticated;

create or replace function public.arcade_duel_my_pending()
returns table(id uuid,status text,challenger_name text,game_name text,
 accept_deadline timestamptz,score_deadline timestamptz)
language plpgsql security definer set search_path=''
as $$
declare v_player uuid;
begin
 select d.player_id into v_player
 from arcade_private.player_pass_devices d
 where d.auth_user_id=(select auth.uid()) and d.revoked_at is null
 order by d.activated_at desc limit 1;
 if v_player is null then
  raise exception 'active Player Pass required' using errcode='42501';
 end if;
 return query
 select c.id,c.status,c.challenger_name,c.game_name,c.response_deadline,c.score_deadline
 from public.arcade_duels c
 where c.opponent_player_id=v_player and c.status='pending'
  and c.response_deadline>now() and c.score_deadline>now()
 order by c.created_at asc limit 25;
end;
$$;

create or replace function public.arcade_duel_respond(p_challenge_id uuid,p_decision text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_player uuid;
declare v_updated uuid;
begin
 select d.player_id into v_player
 from arcade_private.player_pass_devices d
 where d.auth_user_id=(select auth.uid()) and d.revoked_at is null
 order by d.activated_at desc limit 1;
 if v_player is null then
  raise exception 'active Player Pass required' using errcode='42501';
 end if;
 if p_challenge_id is null or p_decision not in ('accept','decline') then
  return jsonb_build_object('ok',false);
 end if;
 update public.arcade_duels c
 set status=case when p_decision='accept' then 'accepted' else 'declined' end,
     responded_at=now()
 where c.id=p_challenge_id and c.opponent_player_id=v_player
  and c.status='pending' and now()<c.response_deadline and now()<c.score_deadline
 returning c.id into v_updated;
 return jsonb_build_object('ok',v_updated is not null);
end;
$$;
revoke all on function public.arcade_duel_my_pending() from public,anon,authenticated;
revoke all on function public.arcade_duel_respond(uuid,text) from public,anon,authenticated;
grant execute on function public.arcade_duel_my_pending() to authenticated;
grant execute on function public.arcade_duel_respond(uuid,text) to authenticated;

-- Issuance still needs audited implementation: resolve caller player via active
-- device; opponent parameter is player ID; reject self and inactive opponents;
-- enforce game catalog, oath, idempotency, concurrency and Eastern deadlines;
-- write private outbox by opponent_player_id (not auth user ID).
-- At push time resolve each opted-in private subscription for that player;
-- include only devices registered to recipient Player Pass (including personal tablet); recheck revocation. Never send from browser.
-- DO NOT RUN old staging create SQL (arcade_test_player_pass_devices).
-- Review definer permissions, anonymous auth, RLS, and existing table conflicts.
