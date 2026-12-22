
-- Private, independently scheduled trivia stock alerts; does not assign questions.
create table arcade_private.trivia_restock_monitor (
 singleton boolean primary key default true check(singleton),
 cycle uuid not null default gen_random_uuid(),
 last_unused integer check(last_unused>=0),
 last_checked_at timestamptz
);
insert into arcade_private.trivia_restock_monitor(singleton) values(true);
create table arcade_private.trivia_restock_alerts (
 id uuid primary key default gen_random_uuid(),
 cycle uuid not null,
 threshold integer not null check(threshold in (60,30,7,0)),
 status text not null default 'pending' check(status in ('pending','dispatching','sent','superseded','needs_review')),
 created_at timestamptz not null default now(),
 next_attempt_at timestamptz not null default now(),
 token_hash text,
 token_expires_at timestamptz,
 attempts integer not null default 0,
 first_attempt_at timestamptz,
 sent_at timestamptz,
 provider_id text,
 last_error text,
 unique(cycle,threshold)
);
alter table arcade_private.trivia_restock_monitor enable row level security;
alter table arcade_private.trivia_restock_alerts enable row level security;
revoke all on arcade_private.trivia_restock_monitor,arcade_private.trivia_restock_alerts from public,anon,authenticated;
create function arcade_private.trivia_stock_threshold(p_unused integer) returns integer
language sql immutable strict set search_path='' as $$
 select case when p_unused<=0 then 0 when p_unused<=7 then 7 when p_unused<=30 then 30 when p_unused<=60 then 60 else null end
$$;
revoke all on function arcade_private.trivia_stock_threshold(integer) from public,anon,authenticated;
create function arcade_private.trivia_unused_count() returns integer
language sql stable set search_path='' as $$
 select count(*)::integer from arcade_private.trivia_questions q
 where q.enabled and not exists(select 1 from arcade_private.trivia_days d where d.question_id=q.id)
$$;
revoke all on function arcade_private.trivia_unused_count() from public,anon,authenticated;

-- Scheduler only; random short-lived one-time capability. No persistent worker secret.
create function arcade_private.trivia_restock_tick(p_dispatch boolean default true) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
 m arcade_private.trivia_restock_monitor%rowtype;
 a arcade_private.trivia_restock_alerts%rowtype;
 v_unused integer; v_t integer; v_token text;
begin
 select * into m from arcade_private.trivia_restock_monitor where singleton for update;
 v_unused:=arcade_private.trivia_unused_count();
 if v_unused>60 and m.last_unused<=60 then
   update arcade_private.trivia_restock_alerts set status='superseded',token_hash=null,token_expires_at=null
     where cycle=m.cycle and status in ('pending','dispatching','needs_review');
   m.cycle:=gen_random_uuid();
 end if;
 update arcade_private.trivia_restock_monitor set cycle=m.cycle,last_unused=v_unused,last_checked_at=now() where singleton;
 if not exists(select 1 from arcade_private.trivia_config where singleton and enabled) then
   return jsonb_build_object('unused',v_unused,'status','disabled');
 end if;
 v_t:=arcade_private.trivia_stock_threshold(v_unused);
 if v_t is null then return jsonb_build_object('unused',v_unused,'status','healthy'); end if;
 -- Never catch up obsolete thresholds or escalate backward after a partial refill.
 if exists(select 1 from arcade_private.trivia_restock_alerts where cycle=m.cycle and threshold<v_t) then
   return jsonb_build_object('unused',v_unused,'status','more_urgent_already_recorded');
 end if;
 update arcade_private.trivia_restock_alerts set status='superseded',token_hash=null,token_expires_at=null
   where cycle=m.cycle and threshold>v_t and status in ('pending','dispatching','needs_review');
 insert into arcade_private.trivia_restock_alerts(cycle,threshold) values(m.cycle,v_t) on conflict do nothing;
 select * into a from arcade_private.trivia_restock_alerts where cycle=m.cycle and threshold=v_t for update;
 if a.status in ('sent','superseded','needs_review') then return jsonb_build_object('unused',v_unused,'status',a.status); end if;
 -- Stop ambiguous retries long before provider idempotency retention could expire.
 if a.first_attempt_at<now()-interval '7 days' then
   update arcade_private.trivia_restock_alerts set status='needs_review',token_hash=null,token_expires_at=null,last_error='Retry window expired' where id=a.id;
   return jsonb_build_object('unused',v_unused,'status','needs_review');
 end if;
 if not p_dispatch or extract(hour from now() at time zone 'America/New_York') not between 9 and 21
    or a.next_attempt_at>now() then
   return jsonb_build_object('unused',v_unused,'status','waiting');
 end if;
 v_token:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 update arcade_private.trivia_restock_alerts set status='dispatching',
   token_hash=encode(extensions.digest(v_token,'sha256'),'hex'),token_expires_at=now()+interval '5 minutes',
   next_attempt_at=now()+interval '1 hour' where id=a.id;
 perform net.http_post(url:='https://jrqzwlowxofnyqpmjgkg.supabase.co/functions/v1/trivia-restock-worker',
   headers:=jsonb_build_object('Content-Type','application/json','x-trivia-stock-token',v_token),
   body:='{}'::jsonb,timeout_milliseconds:=30000);
 return jsonb_build_object('unused',v_unused,'status','queued','threshold',v_t);
end;
$$;
revoke all on function arcade_private.trivia_restock_tick(boolean) from public,anon,authenticated,service_role;

-- Public API wrapper callable only by the Edge function's server role. It can
-- claim only a real, unexpired scheduler capability, not a caller-selected recipient.
create function public.arcade_trivia_restock_claim(p_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 a arcade_private.trivia_restock_alerts%rowtype;
 v_unused integer; v_targets text[]; v_count integer;
begin
 if p_token is null or p_token!~'^[0-9a-f]{64}$' then return null; end if;
 -- Lock order matches tick: monitor, then alert.
 perform 1 from arcade_private.trivia_restock_monitor where singleton for update;
 select * into a from arcade_private.trivia_restock_alerts
 where token_hash=encode(extensions.digest(p_token,'sha256'),'hex')
 and status='dispatching' and token_expires_at>now() for update;
 if not found then return null; end if;
 update arcade_private.trivia_restock_alerts set token_hash=null,token_expires_at=null where id=a.id;
 v_unused:=arcade_private.trivia_unused_count();
 if not exists(select 1 from arcade_private.trivia_config where singleton and enabled)
 or arcade_private.trivia_stock_threshold(v_unused) is distinct from a.threshold
 or not exists(select 1 from arcade_private.trivia_restock_monitor where singleton and cycle=a.cycle) then
   update arcade_private.trivia_restock_alerts set status='pending',last_error='Stock or activation changed before delivery' where id=a.id;
   return null;
 end if;
 select count(distinct p.id),array_agg(distinct s.subscription_id) filter(where s.subscription_id is not null)
 into v_count,v_targets
 from arcade_private.player_pass_players p
 join arcade_private.player_pass_admins ad on ad.player_id=p.id and ad.revoked_at is null
 left join arcade_private.player_pass_devices d on d.player_id=p.id and d.auth_user_id is not null and d.revoked_at is null
 left join arcade_private.player_push_subscriptions s on s.device_id=d.id and s.revoked_at is null
 where upper(trim(p.iscored_handle))='DON';
 if v_count<>1 or coalesce(cardinality(v_targets),0)=0 then
   update arcade_private.trivia_restock_alerts set status='pending',last_error='No verified DON push target' where id=a.id;
   return null;
 end if;
 update arcade_private.trivia_restock_alerts set attempts=attempts+1,first_attempt_at=coalesce(first_attempt_at,now()),last_error=null
 where id=a.id returning * into a;
 return jsonb_build_object('id',a.id,'threshold',a.threshold,'attempt',a.attempts,'targets',to_jsonb(v_targets));
end;
$$;
revoke all on function public.arcade_trivia_restock_claim(text) from public,anon,authenticated;
grant execute on function public.arcade_trivia_restock_claim(text) to service_role;

create function public.arcade_trivia_restock_finish(p_id uuid,p_attempt integer,p_status text,p_provider_id text default null) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if p_status is null or p_status not in ('sent','pending') or (p_status='sent' and (p_provider_id is null or length(p_provider_id) not between 1 and 100)) then return false; end if;
 update arcade_private.trivia_restock_alerts
 set status=p_status,provider_id=case when p_status='sent' then p_provider_id else null end,
 sent_at=case when p_status='sent' then now() else null end,
 last_error=case when p_status='pending' then 'Provider acceptance not confirmed; retry scheduled' else null end
 where id=p_id and attempts=p_attempt and status='dispatching' and token_hash is null;
 return found;
end;
$$;
revoke all on function public.arcade_trivia_restock_finish(uuid,integer,text,text) from public,anon,authenticated;
grant execute on function public.arcade_trivia_restock_finish(uuid,integer,text,text) to service_role;
