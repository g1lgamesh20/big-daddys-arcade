-- REVIEW ONLY: do not apply to staging or production without operator approval.
-- A single recipient's due Props rows become one reserved digest.
-- No automatic retries of ambiguous provider outcomes.
create table if not exists arcade_private.personal_push_props_digests (
  id bigint generated always as identity primary key,
  recipient_player_id uuid not null references arcade_private.player_pass_players(id),
  status text not null default 'reserved'
    check(status in ('reserved','sent','failed','suppressed')),
  reserved_at timestamptz not null default now(),
  finished_at timestamptz,
  provider_notification_id text,
  last_error text
);
create table if not exists arcade_private.personal_push_props_digest_items (
  outbox_id bigint primary key references arcade_private.personal_push_outbox(id),
  digest_id bigint not null references arcade_private.personal_push_props_digests(id)
);
create index if not exists personal_push_props_digest_items_digest_idx
  on arcade_private.personal_push_props_digest_items(digest_id);
alter table arcade_private.personal_push_props_digests enable row level security;
alter table arcade_private.personal_push_props_digest_items enable row level security;
revoke all on arcade_private.personal_push_props_digests from public,anon,authenticated;
revoke all on arcade_private.personal_push_props_digest_items from public,anon,authenticated;

-- Lock the Player Pass owner row to serialize all claims for that recipient.
-- Concurrent workers skip locked owners, preventing split digests.
create or replace function public.arcade_personal_push_props_claim(
  p_cutoff timestamptz,p_limit integer default 500
) returns table(digest_id bigint, recipient_player_id uuid, props_count integer)
language plpgsql security definer set search_path = ''
as $$
declare v_player uuid;v_digest bigint;v_count integer;
begin
  if p_cutoff is null or p_limit is null or p_limit<1 or p_limit>500 then
    raise exception 'Invalid Props claim arguments';
  end if;
  select p.id into v_player
  from arcade_private.player_pass_players p
  where exists (
    select 1 from arcade_private.personal_push_outbox o
    where o.recipient_player_id=p.id and o.kind='medal_props'
      and o.status='pending' and o.occurred_at>=p_cutoff
      and o.due_at<=now() and o.due_at>=o.occurred_at+interval '2 hours'
  )
  order by p.id for update of p skip locked limit 1;
  if v_player is null then return;end if;
  -- Refuse partial digests: if more rows are due than can fit, hold.
  select count(*) into v_count
  from arcade_private.personal_push_outbox o
  where o.recipient_player_id=v_player and o.kind='medal_props'
    and o.status='pending' and o.occurred_at>=p_cutoff and o.due_at<=now() and o.due_at>=o.occurred_at+interval '2 hours';
  if v_count=0 or v_count>p_limit then return;end if;
  insert into arcade_private.personal_push_props_digests(recipient_player_id)
  values(v_player) returning id into v_digest;
  with picked as (
    select o.id from arcade_private.personal_push_outbox o
    where o.recipient_player_id=v_player and o.kind='medal_props'
      and o.status='pending' and o.occurred_at>=p_cutoff and o.due_at<=now() and o.due_at>=o.occurred_at+interval '2 hours'
    order by o.id for update
  ), changed as (
    update arcade_private.personal_push_outbox o
    set status='reserved',reserved_at=now(),attempt_count=o.attempt_count+1
    from picked where o.id=picked.id returning o.id
  )
  insert into arcade_private.personal_push_props_digest_items(outbox_id,digest_id)
  select id,v_digest from changed;
  if (select count(*) from arcade_private.personal_push_props_digest_items i
      where i.digest_id=v_digest)<>v_count then
    raise exception 'Props digest claim count mismatch';
  end if;
  digest_id:=v_digest;recipient_player_id:=v_player;props_count:=v_count;
  return next;
end;
$$;

create or replace function public.arcade_personal_push_props_finish(
  p_digest_id bigint,p_status text,p_provider_id text default null,p_error text default null
) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare v_count integer;v_expected integer;
begin
  if p_digest_id is null then return false;end if;
  if p_status is null or p_status not in ('sent','failed','suppressed') then
    raise exception 'Invalid Props digest finish status';
  end if;
  update arcade_private.personal_push_props_digests d
  set status=p_status,finished_at=now(),provider_notification_id=p_provider_id,
      last_error=left(p_error,500)
  where d.id=p_digest_id and d.status='reserved';
  if not found then return false;end if;
  select count(*) into v_expected
  from arcade_private.personal_push_props_digest_items i
  where i.digest_id=p_digest_id;
  if v_expected=0 then raise exception 'Digest has no items';end if;
  update arcade_private.personal_push_outbox o
  set status=p_status,provider_notification_id=p_provider_id,
      last_error=left(p_error,500),
      sent_at=case when p_status='sent' then now() else null end
  where o.id in (select i.outbox_id
    from arcade_private.personal_push_props_digest_items i where i.digest_id=p_digest_id)
    and o.status='reserved';
  get diagnostics v_count=row_count;
  if v_count<>v_expected then raise exception 'Digest reserved item count mismatch';end if;
  return true;
end;
$$;
revoke all on function public.arcade_personal_push_props_claim(timestamptz,integer)
  from public,anon,authenticated;
revoke all on function public.arcade_personal_push_props_finish(bigint,text,text,text)
  from public,anon,authenticated;
grant execute on function public.arcade_personal_push_props_claim(timestamptz,integer) to service_role;
grant execute on function public.arcade_personal_push_props_finish(bigint,text,text,text) to service_role;
-- RESERVED digests remain reserved on crash/unknown provider outcome.
-- No scheduler, provider sender or automatic requeue in this draft.
