create table arcade_private.duel_progress_push (
 duel_id uuid primary key references public.arcade_duels(id),
 recipient_player_id uuid not null references arcade_private.player_pass_players(id),
 submitted_side text not null check(submitted_side in ('challenger','opponent')),
 claimed_at timestamptz not null default now(),
 status text not null default 'claimed' check(status in ('claimed','sent','suppressed','failed')),
 provider_id text,
 finished_at timestamptz
);
alter table arcade_private.duel_progress_push enable row level security;
revoke all on arcade_private.duel_progress_push from public,anon,authenticated;
grant select,insert,update on arcade_private.duel_progress_push to service_role;
create function public.arcade_duel_claim_progress(p_duel_id uuid,p_side text,p_submitted_at timestamptz) returns uuid
language plpgsql security definer set search_path='' as $$
declare recipient uuid;
begin
 if p_side is null or p_side not in ('challenger','opponent') or p_submitted_at is null or p_submitted_at < '2026-12-06T17:04:01Z'::timestamptz or p_submitted_at > now() then return null; end if;
 insert into arcade_private.duel_progress_push(duel_id,recipient_player_id,submitted_side)
 select d.id,case when p_side='challenger' then d.opponent_player_id else d.challenger_player_id end,p_side
 from public.arcade_duels d join public.arcade_duel_public_events e on e.duel_id=d.id and e.event_type='accepted'
 where d.id=p_duel_id and d.status='accepted' and now()<d.score_deadline and p_submitted_at>=d.created_at and p_submitted_at<d.score_deadline
 and ((p_side='challenger' and e.challenger_live_score is not null and e.opponent_live_score is null) or (p_side='opponent' and e.opponent_live_score is not null and e.challenger_live_score is null))
 on conflict(duel_id) do nothing returning recipient_player_id into recipient;
 return recipient;
end; $$;
create function public.arcade_duel_finish_progress(p_duel_id uuid,p_status text,p_provider_id text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if p_status is null or p_status not in ('sent','suppressed','failed') or (p_status='sent' and (p_provider_id is null or length(trim(p_provider_id))=0 or length(p_provider_id)>200)) then return false; end if;
 update arcade_private.duel_progress_push set status=p_status,provider_id=case when p_status='sent' then p_provider_id else null end,finished_at=now() where duel_id=p_duel_id and status='claimed';
 return found;
end; $$;
revoke all on function public.arcade_duel_claim_progress(uuid,text,timestamptz),public.arcade_duel_finish_progress(uuid,text,text) from public,anon,authenticated;
grant execute on function public.arcade_duel_claim_progress(uuid,text,timestamptz),public.arcade_duel_finish_progress(uuid,text,text) to service_role;