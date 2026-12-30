-- Private shared-social push outbox: independent of achievement delivery and legacy score alerts.
create table arcade_private.activity_push_deliveries (
 evidence_id bigint primary key references arcade_private.activity_evidence(id),
 status text not null check(status in ('reserved','sent','suppressed','failed')),
 claimed_at timestamptz not null default now(), finished_at timestamptz, provider_id text, error text
);
alter table arcade_private.activity_push_deliveries enable row level security;
revoke all on arcade_private.activity_push_deliveries from public,anon,authenticated;
create function public.arcade_activity_push_claim() returns table(
 id bigint, event_key text, kind text, title text, body text, target_url text, recipient_player_id uuid
) language sql security definer set search_path='' as $$
 with eligible as (
 select e.id,e.kind,e.recipient_id from arcade_private.activity_evidence e
 where e.kind in ('trash_talk','give_props') and e.recipient_id is not null and e.recipient_id<>e.player_id
 and e.occurred_at>=now()-interval '7 days'
 and not exists(select 1 from arcade_private.activity_push_deliveries d where d.evidence_id=e.id)
 and (e.target_key not like 'moment:%' or exists(select 1 from arcade_private.moment_posts m where 'moment:'||m.id::text=e.target_key and m.deleted_at is null))
 and (e.kind<>'trash_talk' or exists(select 1 from arcade_private.activity_comments c where c.id::text=e.source_id and c.deleted_at is null))
 order by e.id limit 1 for update of e skip locked
 ), reserved as (
 insert into arcade_private.activity_push_deliveries(evidence_id,status) select eligible.id,'reserved' from eligible on conflict do nothing returning evidence_id
 )
 select e.id, 'activity:'||e.id::text,'activity',
 case e.kind when 'give_props' then '🪙 YOU GOT PROPS!' else '💬 NEW COMMENT!' end,
 case e.kind when 'give_props' then 'A player gave Props to your arcade post. Open Legends Hub to view.' else 'A player commented on your arcade post. Open Legends Hub to view.' end,
 'https://g1lgamesh20.github.io/big-daddys-arcade/#legends-inbox',e.recipient_id
 from eligible e join reserved r on r.evidence_id=e.id
$$;
create function public.arcade_activity_push_finish(p_id bigint,p_status text,p_provider_id text,p_error text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_status not in ('sent','suppressed','failed') then return false; end if;
 update arcade_private.activity_push_deliveries set status=p_status,finished_at=now(),provider_id=left(p_provider_id,200),error=left(p_error,250)
 where evidence_id=p_id and status='reserved';
 return found;
end $$;
revoke all on function public.arcade_activity_push_claim(),public.arcade_activity_push_finish(bigint,text,text,text) from public,anon,authenticated;
grant execute on function public.arcade_activity_push_claim(),public.arcade_activity_push_finish(bigint,text,text,text) to service_role;
