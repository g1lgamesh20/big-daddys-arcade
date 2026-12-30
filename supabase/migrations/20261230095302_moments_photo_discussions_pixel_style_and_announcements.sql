-- Reversible display style and private, per-photo conversations.
alter table arcade_private.moment_posts add column pixelated_indices int[] not null default '{}' check (cardinality(pixelated_indices)<=5 and pixelated_indices <@ array[0,1,2,3,4]);
alter table arcade_private.activity_reactions drop constraint activity_reactions_reaction_check;
alter table arcade_private.activity_reactions add constraint activity_reactions_reaction_check check (reaction in ('heart','invader','joystick','gamepad','quarter','trophy','poop','angry','laugh','puke','sad','wow','thumbsup'));
create function arcade_private.moment_target_available(p_key text) returns boolean language sql stable set search_path='' as $$
 select case
 when p_key like 'moment:%' then exists(select 1 from arcade_private.moment_posts m where m.deleted_at is null and 'moment:'||m.id::text=p_key)
 when p_key like 'moment_photo:%' then exists(select 1 from arcade_private.moment_posts m cross join lateral generate_series(0,cardinality(m.media_paths)-1) i where m.deleted_at is null and 'moment_photo:'||m.id::text||':'||i::text=p_key)
 else true end
$$;
revoke all on function arcade_private.moment_target_available(text) from public,anon,authenticated;
create function arcade_private.moment_thread_preview(p_key text) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object(
 'reactions',(select coalesce(jsonb_object_agg(r.reaction,r.n),'{}') from (select reaction,count(*) n from arcade_private.activity_reactions where target_key=p_key group by reaction) r),
 'comments',(select coalesce(jsonb_agg(c.item order by c.created_at),'[]') from (select c.created_at,jsonb_build_object('player',p.iscored_handle,'message',c.message,'date',c.created_at) item from arcade_private.activity_comments c join arcade_private.player_pass_players p on p.id=c.player_id where c.target_key=p_key and c.deleted_at is null order by c.created_at desc limit 3) c)
 )
$$;
revoke all on function arcade_private.moment_thread_preview(text) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION public.arcade_moments_action(p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=arcade_private.moment_player(); auth_id uuid:=(select auth.uid()); handle text;
 admin boolean:=false; post_id uuid; comment_id uuid; k text; recipient uuid; post arcade_private.moment_posts%rowtype;
 title_text text; story_text text; msg text; reaction_text text; existing_reaction text; v_event_day date;
 paths text[]:='{}'; object_name text; fingerprints text[]:='{}'; fingerprint text; etag text; result jsonb;
 offset_n int; year_n int; search_text text; recent_flag boolean:=false; photo_index int; style_on boolean; inserted_count int; cutoff_day date:=(now() at time zone 'America/New_York')::date;
begin
 if actor is null then raise exception 'Verified Player Pass required' using errcode='42501'; end if;
 select p.iscored_handle into handle from arcade_private.player_pass_players p where p.id=actor;
 select coalesce(bool_or(r.is_admin),false) into admin from public.arcade_my_player_pass_role() r;
 if p_action='status' then return jsonb_build_object('ok',true,'player',handle,'admin',admin); end if;
 if p_action='header' then
  select jsonb_build_object('ok',true,'image',encode(image,'base64')) into result from arcade_private.moment_header where singleton;
  return coalesce(result,jsonb_build_object('ok',false));
 end if;
 if p_action='list' then
  offset_n:=greatest(0,least(10000,coalesce((p_payload->>'offset')::int,0)));
  year_n:=nullif(p_payload->>'year','')::int;
  search_text:=left(btrim(coalesce(p_payload->>'search','')),100);
  recent_flag:=coalesce((p_payload->>'recent')::boolean,false);
  select coalesce(jsonb_agg(data.row_data order by data.sort_day desc,data.created_at desc,data.id),'[]') into result
  from (
   select m.id,case when recent_flag then (m.created_at at time zone 'America/New_York')::date else m.event_day end as sort_day,m.created_at,
    jsonb_build_object('id',m.id,'player',p.iscored_handle,'title',m.title,'story',m.story,'event_day',m.event_day,'created_at',m.created_at,'photos',m.media_paths,'pixelated_indices',m.pixelated_indices,'can_edit',(m.player_id=actor or admin),
     'discussion',arcade_private.moment_thread_preview('moment:'||m.id::text),
     'photo_discussions',(select coalesce(jsonb_agg(arcade_private.moment_thread_preview('moment_photo:'||m.id::text||':'||i::text) order by i),'[]'::jsonb) from generate_series(0,cardinality(m.media_paths)-1) i)) row_data
   from arcade_private.moment_posts m join arcade_private.player_pass_players p on p.id=m.player_id
   where m.deleted_at is null and (nullif(p_payload->>'id','') is null or m.id::text=p_payload->>'id') and (year_n is null or extract(year from m.event_day)=year_n)
    and (search_text='' or strpos(lower(m.title||' '||m.story||' '||p.iscored_handle),lower(search_text))>0)
   order by sort_day desc,m.created_at desc,m.id limit 25 offset offset_n
  ) data;
  return jsonb_build_object('ok',true,'player',handle,'admin',admin,'items',result);
 end if;
 if p_action in ('post','edit','delete','set_photo_style') then
  post_id:=(p_payload->>'id')::uuid;
  if post_id is null then raise exception 'Missing post ID'; end if;
  select * into post from arcade_private.moment_posts m where m.id=post_id for update;
  if p_action='post' and post.id is not null then
   if post.player_id=actor and post.deleted_at is null then return jsonb_build_object('ok',true,'id',post_id); end if;
   raise exception 'Post ID already used' using errcode='42501';
  end if;
  if p_action<>'post' and (post.id is null or post.deleted_at is not null or (post.player_id<>actor and not admin)) then raise exception 'Post unavailable' using errcode='42501'; end if;
  if p_action='set_photo_style' then
   photo_index:=(p_payload->>'photo_index')::int;
   if photo_index is null or photo_index<0 or photo_index>=cardinality(post.media_paths) or jsonb_typeof(p_payload->'pixelated') is distinct from 'boolean' then raise exception 'Invalid photo style'; end if;
   style_on:=(p_payload->>'pixelated')::boolean;
   update arcade_private.moment_posts set pixelated_indices=case when style_on then array_append(array_remove(pixelated_indices,photo_index),photo_index) else array_remove(pixelated_indices,photo_index) end,updated_at=now() where id=post_id;
   return jsonb_build_object('ok',true,'pixelated',style_on);
  end if;
  if p_action='delete' then
   update arcade_private.moment_posts set deleted_at=now() where id=post_id;
   return jsonb_build_object('ok',true,'photos',post.media_paths);
  end if;
  title_text:=btrim(coalesce(p_payload->>'title',''));
  story_text:=btrim(coalesce(p_payload->>'story',''));
  v_event_day:=(p_payload->>'event_day')::date;
  if v_event_day is null or v_event_day>cutoff_day or v_event_day<date '1900-01-01' or length(title_text)>100 or length(story_text)>2000 then raise exception 'Invalid title, story or date'; end if;
  if p_action='edit' then
   if title_text||story_text='' and cardinality(post.media_paths)=0 then raise exception 'Enter a story or add a photo'; end if;
   update arcade_private.moment_posts set title=title_text,story=story_text,event_day=v_event_day,updated_at=now() where id=post_id;
   return jsonb_build_object('ok',true,'id',post_id);
  end if;
  if jsonb_typeof(coalesce(p_payload->'photos','[]'::jsonb))<>'array' then raise exception 'Invalid photos'; end if;
  select coalesce(array_agg(value),'{}') into paths from jsonb_array_elements_text(coalesce(p_payload->'photos','[]'::jsonb)) v(value);
  if cardinality(paths)>5 or (title_text||story_text='' and cardinality(paths)=0) then raise exception 'Enter a story or one to five photos'; end if;
  if cardinality(paths)<>(select count(distinct x) from unnest(paths) x) then raise exception 'Duplicate attachment'; end if;
  foreach object_name in array paths loop
   if object_name !~ ('^'||auth_id::text||'/'||post_id::text||'/[0-4][.]jpg$') then raise exception 'Invalid photo location' using errcode='42501'; end if;
   select coalesce(o.metadata->>'eTag',o.metadata->>'etag',o.name) into etag from storage.objects o where o.bucket_id='arcade-moments-private' and o.name=object_name;
   if etag is null then raise exception 'Photo upload not found'; end if;
   fingerprints:=array_append(fingerprints,etag);
  end loop;
  -- An immutable submission id plus normalized content fingerprint prevents re-credit on edit/retry/repost.
  perform pg_advisory_xact_lock(hashtextextended(actor::text,401));
  insert into arcade_private.moment_posts(id,player_id,title,story,event_day,media_paths,pixelated_indices)
   values(post_id,actor,title_text,story_text,v_event_day,paths,case when coalesce((p_payload->>'pixelate_all')::boolean,false) then array(select generate_series(0,cardinality(paths)-1)) else '{}'::int[] end);
  k:='moment:'||post_id::text;
  insert into arcade_private.activity_threads(target_key,recipient_id) values(k,actor);
  fingerprint:=md5(jsonb_build_array(lower(title_text),lower(story_text),v_event_day,(select coalesce(jsonb_agg(x order by x),'[]') from unnest(fingerprints) x))::text);
  insert into arcade_private.activity_evidence(source_id,kind,player_id,target_key,recipient_id)
   values(fingerprint,'moment_post',actor,k,actor) on conflict do nothing;
  return jsonb_build_object('ok',true,'id',post_id);
 end if;
 if p_action='alerts' then
  select coalesce(jsonb_agg(row_data order by occurred_at desc),'[]') into result
  from (select e.occurred_at,jsonb_build_object('id',e.id,'kind',e.kind,'actor',p.iscored_handle,'target',e.target_key,'date',e.occurred_at,'reaction',e.reaction) row_data
   from arcade_private.activity_evidence e join arcade_private.player_pass_players p on p.id=e.player_id
   where e.recipient_id=actor and e.player_id<>actor and e.kind in ('trash_talk','give_props')
   and arcade_private.moment_target_available(e.target_key)
   order by e.occurred_at desc limit 80) data;
  return jsonb_build_object('ok',true,'items',result);
 end if;
 if p_action not in ('thread','comment','delete_comment','react','undo') then raise exception 'Invalid action'; end if;
 k:=p_payload->>'target';
 if k is null or length(k)>200 then raise exception 'Invalid discussion'; end if;
 if k like 'moment:%' then
  if not exists(select 1 from arcade_private.moment_posts m where 'moment:'||m.id::text=k and m.deleted_at is null) then raise exception 'Moment unavailable' using errcode='42501'; end if;
 elsif k ~ '^moment_photo:[a-f0-9-]{36}:[0-4]$' then
  select m.player_id into recipient from arcade_private.moment_posts m where m.id::text=split_part(k,':',2) and m.deleted_at is null and cardinality(m.media_paths)>split_part(k,':',3)::int;
  if not found then raise exception 'Photo unavailable' using errcode='42501'; end if;
  insert into arcade_private.activity_threads(target_key,recipient_id) values(k,recipient) on conflict do nothing;
 elsif k ~ '^community:[0-9]{1,18}$' then
  select p.id into recipient from public.arcade_community_comments c left join arcade_private.player_pass_players p on p.iscored_handle=c.player_initials where c.id=split_part(k,':',2)::bigint and not c.is_hidden;
  if not found then raise exception 'Message unavailable' using errcode='42501'; end if;
  insert into arcade_private.activity_threads(target_key,recipient_id) values(k,recipient) on conflict do nothing;
 elsif k like 'duel:%' then
  select p.id into recipient from public.arcade_duel_public_events d left join arcade_private.player_pass_players p
   on p.iscored_handle=case when d.event_type='issued' then d.challenger_name when d.event_type='completed' then coalesce(d.winner_name,d.challenger_name) else d.opponent_name end
   where 'duel:'||d.event_key=k and d.event_type in ('issued','accepted','declined','completed');
  if not found then raise exception 'Duel unavailable' using errcode='42501'; end if;
  insert into arcade_private.activity_threads(target_key,recipient_id) values(k,recipient) on conflict do nothing;
 elsif k !~ '^(news|award):[A-Za-z0-9:_-]{1,175}$' then raise exception 'Unsupported discussion';
 end if;
 select t.recipient_id into recipient from arcade_private.activity_threads t where t.target_key=k;
 if not found then return jsonb_build_object('ok',false,'code','target_unregistered'); end if;
 if p_action='comment' then
  msg:=btrim(coalesce(p_payload->>'message','')); comment_id:=(p_payload->>'id')::uuid;
  if comment_id is null or length(msg) not between 1 and 160 then raise exception 'Enter 1–160 characters'; end if;
  insert into arcade_private.activity_comments(id,target_key,player_id,message) values(comment_id,k,actor,msg) on conflict do nothing;
  get diagnostics inserted_count=row_count;
  if inserted_count=0 and not exists(select 1 from arcade_private.activity_comments c where c.id=comment_id and c.target_key=k and c.player_id=actor and c.message=msg) then raise exception 'Comment ID already used'; end if;
  if inserted_count=1 then insert into arcade_private.activity_evidence(source_id,kind,player_id,target_key,recipient_id) values(comment_id::text,'trash_talk',actor,k,recipient); end if;
 elsif p_action='delete_comment' then
  comment_id:=(p_payload->>'id')::uuid;
  update arcade_private.activity_comments set deleted_at=now() where id=comment_id and target_key=k and (player_id=actor or admin) and deleted_at is null;
  if not found then raise exception 'Comment unavailable' using errcode='42501'; end if;
 elsif p_action='react' then
  reaction_text:=p_payload->>'reaction';
  if reaction_text is null or not (reaction_text in ('heart','invader','joystick','gamepad','quarter','trophy','poop','angry') or (k ~ '^moment(_photo)?:' and reaction_text in ('laugh','puke','sad','wow','thumbsup'))) then raise exception 'Invalid reaction'; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text||':'||k,402));
  select reaction into existing_reaction from arcade_private.activity_reactions where target_key=k and player_id=actor;
  insert into arcade_private.activity_reactions(target_key,player_id,reaction) values(k,actor,reaction_text)
   on conflict(target_key,player_id) do update set reaction=excluded.reaction,updated_at=now();
  if existing_reaction is distinct from reaction_text and recipient is distinct from actor then
   insert into arcade_private.activity_evidence(source_id,kind,player_id,target_key,recipient_id,reaction)
    values(md5(k||':'||cutoff_day::text),'give_props',actor,k,recipient,reaction_text) on conflict do nothing;
  end if;
 elsif p_action='undo' then
  delete from arcade_private.activity_reactions where target_key=k and player_id=actor;
 end if;
 select jsonb_build_object('ok',true,'player',handle,'comments',
  (select coalesce(jsonb_agg(c.row_data order by c.created_at),'[]') from
   (select c.created_at,jsonb_build_object('id',c.id,'player',p.iscored_handle,'message',c.message,'date',c.created_at,'can_delete',(c.player_id=actor or admin)) row_data
    from arcade_private.activity_comments c join arcade_private.player_pass_players p on p.id=c.player_id where c.target_key=k and c.deleted_at is null order by c.created_at desc limit 100)c),
  'reactions',(select coalesce(jsonb_object_agg(r.reaction,r.n),'{}') from(select reaction,count(*) n from arcade_private.activity_reactions where target_key=k group by reaction) r),
  'mine',(select reaction from arcade_private.activity_reactions where target_key=k and player_id=actor)) into result;
 return result;
end $function$
;
CREATE OR REPLACE FUNCTION public.arcade_activity_push_claim()
 RETURNS TABLE(id bigint, event_key text, kind text, title text, body text, target_url text, recipient_player_id uuid)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
 with eligible as (
 select e.id,e.kind,e.recipient_id from arcade_private.activity_evidence e
 where e.kind in ('trash_talk','give_props') and e.recipient_id is not null and e.recipient_id<>e.player_id
 and e.occurred_at>=now()-interval '7 days'
 and not exists(select 1 from arcade_private.activity_push_deliveries d where d.evidence_id=e.id)
 and arcade_private.moment_target_available(e.target_key)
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
$function$
;
-- Announce one new post to all other verified, opted-in Player Pass members.
-- No private photo, caption, story or broad provider segment enters a push.
create table arcade_private.moment_broadcast_queue (
 post_id uuid primary key references arcade_private.moment_posts(id),
 status text not null default 'pending' check (status in ('pending','reserved','sent','suppressed','failed')),
 created_at timestamptz not null default now(),claimed_at timestamptz,finished_at timestamptz,provider_id text,error text
);
alter table arcade_private.moment_broadcast_queue enable row level security;
revoke all on arcade_private.moment_broadcast_queue from public,anon,authenticated;
create function arcade_private.queue_moment_broadcast() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into arcade_private.moment_broadcast_queue(post_id) values(new.id) on conflict do nothing;
 return new;
end $$;
revoke all on function arcade_private.queue_moment_broadcast() from public,anon,authenticated;
create trigger queue_moment_announcement after insert on arcade_private.moment_posts for each row execute function arcade_private.queue_moment_broadcast();
create function public.arcade_moment_broadcast_claim() returns table(
 id uuid,event_key text,kind text,title text,body text,target_url text,recipient_player_id uuid
) language sql security definer set search_path='' as $$
 with eligible as (
  select q.post_id from arcade_private.moment_broadcast_queue q join arcade_private.moment_posts m on m.id=q.post_id
  where q.status='pending' and q.created_at>=now()-interval '7 days' and m.deleted_at is null
  order by q.created_at,q.post_id limit 1 for update of q skip locked
 ), reserved as (
  update arcade_private.moment_broadcast_queue q set status='reserved',claimed_at=now() from eligible e where q.post_id=e.post_id returning q.post_id
 )
 select m.id,'moment-broadcast:'||m.id::text,'moment_broadcast','📸 EPIC MAN CAVE MOMENTS!',
 p.iscored_handle||case when cardinality(m.media_paths)=1 then ' posted a new picture' when cardinality(m.media_paths)>1 then ' posted new pictures' else ' shared a new memory' end||' in Epic Man Cave Moments!',
 'https://g1lgamesh20.github.io/big-daddys-arcade/#legends-inbox?moment='||m.id::text,m.player_id
 from reserved r join arcade_private.moment_posts m on m.id=r.post_id join arcade_private.player_pass_players p on p.id=m.player_id
$$;
create function public.arcade_moment_broadcast_targets(p_post_id uuid) returns table(subscription_id text)
language sql stable security definer set search_path='' as $$
 select distinct s.subscription_id from arcade_private.moment_posts m
 join arcade_private.moment_broadcast_queue q on q.post_id=m.id and q.status='reserved'
 join arcade_private.player_pass_devices d on d.player_id<>m.player_id and d.auth_user_id is not null and d.revoked_at is null
 join arcade_private.player_push_subscriptions s on s.device_id=d.id and s.revoked_at is null
 where m.id=p_post_id and m.deleted_at is null
 and not exists(select 1 from arcade_private.player_pass_devices own join arcade_private.player_push_subscriptions os on os.device_id=own.id where own.player_id=m.player_id and os.subscription_id=s.subscription_id and own.revoked_at is null and os.revoked_at is null)
$$;
create function public.arcade_moment_broadcast_finish(p_id uuid,p_status text,p_provider_id text,p_error text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_status not in ('sent','suppressed','failed') then return false; end if;
 update arcade_private.moment_broadcast_queue set status=p_status,finished_at=now(),provider_id=left(p_provider_id,200),error=left(p_error,250) where post_id=p_id and status='reserved';
 return found;
end $$;
revoke all on function public.arcade_moment_broadcast_claim(),public.arcade_moment_broadcast_targets(uuid),public.arcade_moment_broadcast_finish(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.arcade_moment_broadcast_claim(),public.arcade_moment_broadcast_targets(uuid),public.arcade_moment_broadcast_finish(uuid,text,text,text) to service_role;

CREATE OR REPLACE FUNCTION public.arcade_moment_media_access(p_name text, p_op text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=arcade_private.moment_player(); admin boolean:=false; own_path boolean;
begin
 if actor is null or p_name is null then return false; end if;
 select coalesce(bool_or(r.is_admin),false) into admin from public.arcade_my_player_pass_role() r;
 own_path:=split_part(p_name,'/',1)=(select auth.uid())::text;
 if p_op='insert' then
  return own_path and p_name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}/[0-4][.]jpg$'
   and not exists(select 1 from arcade_private.moment_posts m where m.id::text=split_part(p_name,'/',2));
 elsif p_op='select' then
  return (own_path and not exists(select 1 from arcade_private.moment_posts m where p_name=any(m.media_paths)))
   or exists(select 1 from arcade_private.moment_posts m where p_name=any(m.media_paths) and (m.deleted_at is null or m.player_id=actor or admin));
 elsif p_op='delete' then
  return not exists(select 1 from arcade_private.moment_posts m where m.deleted_at is null and p_name=any(m.media_paths))
   and ((own_path and not exists(select 1 from arcade_private.moment_posts m where p_name=any(m.media_paths))) or exists(select 1 from arcade_private.moment_posts m where p_name=any(m.media_paths) and m.deleted_at is not null and (m.player_id=actor or admin)));
 end if;
 return false;
end $function$
;
;
