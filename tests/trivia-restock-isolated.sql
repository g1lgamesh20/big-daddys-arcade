begin;
create temp table trivia_restock_monitor (like arcade_private.trivia_restock_monitor including all);
create temp table trivia_restock_alerts (like arcade_private.trivia_restock_alerts including all);
create temp table trivia_config(singleton boolean,enabled boolean);
create temp table stock(n integer);
insert into trivia_restock_monitor(singleton) values(true);
insert into trivia_config values(true,true);
insert into stock values(364);
create function pg_temp.trivia_unused_count() returns integer language sql stable as $$ select n from pg_temp.stock $$;
create function pg_temp.trivia_restock_tick(p_dispatch boolean default true) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
 m pg_temp.trivia_restock_monitor%rowtype;
 a pg_temp.trivia_restock_alerts%rowtype;
 v_unused integer; v_t integer; v_token text;
begin
 select * into m from pg_temp.trivia_restock_monitor where singleton for update;
 v_unused:=pg_temp.trivia_unused_count();
 if v_unused>60 and m.last_unused<=60 then
   update pg_temp.trivia_restock_alerts set status='superseded',token_hash=null,token_expires_at=null
     where cycle=m.cycle and status in ('pending','dispatching','needs_review');
   m.cycle:=gen_random_uuid();
 end if;
 update pg_temp.trivia_restock_monitor set cycle=m.cycle,last_unused=v_unused,last_checked_at=now() where singleton;
 if not exists(select 1 from pg_temp.trivia_config where singleton and enabled) then
   return jsonb_build_object('unused',v_unused,'status','disabled');
 end if;
 v_t:=arcade_private.trivia_stock_threshold(v_unused);
 if v_t is null then return jsonb_build_object('unused',v_unused,'status','healthy'); end if;
 -- Never catch up obsolete thresholds or escalate backward after a partial refill.
 if exists(select 1 from pg_temp.trivia_restock_alerts where cycle=m.cycle and threshold<v_t) then
   return jsonb_build_object('unused',v_unused,'status','more_urgent_already_recorded');
 end if;
 update pg_temp.trivia_restock_alerts set status='superseded',token_hash=null,token_expires_at=null
   where cycle=m.cycle and threshold>v_t and status in ('pending','dispatching','needs_review');
 insert into pg_temp.trivia_restock_alerts(cycle,threshold) values(m.cycle,v_t) on conflict do nothing;
 select * into a from pg_temp.trivia_restock_alerts where cycle=m.cycle and threshold=v_t for update;
 if a.status in ('sent','superseded','needs_review') then return jsonb_build_object('unused',v_unused,'status',a.status); end if;
 -- Stop ambiguous retries long before provider idempotency retention could expire.
 if a.first_attempt_at<now()-interval '7 days' then
   update pg_temp.trivia_restock_alerts set status='needs_review',token_hash=null,token_expires_at=null,last_error='Retry window expired' where id=a.id;
   return jsonb_build_object('unused',v_unused,'status','needs_review');
 end if;
 if not p_dispatch or extract(hour from now() at time zone 'America/New_York') not between 9 and 21
    or a.next_attempt_at>now() then
   return jsonb_build_object('unused',v_unused,'status','waiting');
 end if;
 v_token:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 update pg_temp.trivia_restock_alerts set status='dispatching',
   token_hash=encode(extensions.digest(v_token,'sha256'),'hex'),token_expires_at=now()+interval '5 minutes',
   next_attempt_at=now()+interval '1 hour' where id=a.id;
 raise exception 'Unexpected dispatch in isolated test'; -- perform net.http_post(url:='https://jrqzwlowxofnyqpmjgkg.supabase.co/functions/v1/trivia-restock-worker',
   -- headers and body omitted in test
 return jsonb_build_object('unused',v_unused,'status','queued','threshold',v_t);
end;
$$;

do $$
declare original uuid; replacement uuid;
begin
 select cycle into original from pg_temp.trivia_restock_monitor;
 perform pg_temp.trivia_restock_tick(false);
 if (select count(*) from pg_temp.trivia_restock_alerts)<>0 then raise exception 'healthy created alert'; end if;
 update pg_temp.stock set n=60;
 perform pg_temp.trivia_restock_tick(false);
 perform pg_temp.trivia_restock_tick(false);
 if (select count(*) from pg_temp.trivia_restock_alerts)<>1 then raise exception 'duplicate 60 alert'; end if;
 update pg_temp.trivia_restock_alerts set status='sent' where threshold=60;
 update pg_temp.stock set n=6;
 perform pg_temp.trivia_restock_tick(false);
 if not exists(select 1 from pg_temp.trivia_restock_alerts where threshold=7) or exists(select 1 from pg_temp.trivia_restock_alerts where threshold=30) then raise exception 'missed thresholds not coalesced'; end if;
 update pg_temp.stock set n=20;
 perform pg_temp.trivia_restock_tick(false);
 if exists(select 1 from pg_temp.trivia_restock_alerts where threshold=30) then raise exception 'partial refill rearmed a less urgent threshold'; end if;
 update pg_temp.stock set n=0;
 perform pg_temp.trivia_restock_tick(false);
 if not exists(select 1 from pg_temp.trivia_restock_alerts where threshold=0) or not exists(select 1 from pg_temp.trivia_restock_alerts where threshold=7 and status='superseded') then raise exception 'urgent alert did not supersede pending one'; end if;
 update pg_temp.stock set n=365;
 perform pg_temp.trivia_restock_tick(false);
 select cycle into replacement from pg_temp.trivia_restock_monitor;
 if original=replacement then raise exception 'restock failed to rearm'; end if;
 if exists(select 1 from pg_temp.trivia_restock_alerts where cycle=original and status in ('pending','dispatching')) then raise exception 'stale alert not canceled'; end if;
 update pg_temp.stock set n=60;
 perform pg_temp.trivia_restock_tick(false);
 if (select count(*) from pg_temp.trivia_restock_alerts where threshold=60)<>2 then raise exception 'new cycle did not rearm 60'; end if;
end;
$$;
rollback;