
-- Dedicated, private Moments archive and shared verified-player discussion threads.
-- The original medal/community tables are untouched.
create table arcade_private.moment_posts (
  id uuid primary key,
  player_id uuid not null references arcade_private.player_pass_players(id),
  title text not null default '' check(length(title)<=100),
  story text not null default '' check(length(story)<=2000),
  event_day date not null,
  media_paths text[] not null default '{}' check(cardinality(media_paths)<=5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check(length(btrim(title||story))>0 or cardinality(media_paths)>0)
);
create index moment_posts_archive on arcade_private.moment_posts(event_day desc,created_at desc,id) where deleted_at is null;
create index moment_posts_player on arcade_private.moment_posts(player_id);
create table arcade_private.moment_header (
  singleton boolean primary key default true check(singleton),
  image bytea not null check(octet_length(image)<=1000000)
);
create table arcade_private.activity_threads (
  target_key text primary key check(length(target_key) between 3 and 200),
  recipient_id uuid references arcade_private.player_pass_players(id),
  created_at timestamptz not null default now()
);
create table arcade_private.activity_comments (
  id uuid primary key,
  target_key text not null references arcade_private.activity_threads(target_key),
  player_id uuid not null references arcade_private.player_pass_players(id),
  message text not null check(length(btrim(message)) between 1 and 160),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index activity_comments_thread on arcade_private.activity_comments(target_key,created_at) where deleted_at is null;
create table arcade_private.activity_reactions (
  target_key text not null references arcade_private.activity_threads(target_key),
  player_id uuid not null references arcade_private.player_pass_players(id),
  reaction text not null check(reaction in ('heart','invader','joystick','gamepad','quarter','trophy','poop','angry')),
  updated_at timestamptz not null default now(),
  primary key(target_key,player_id)
);
create table arcade_private.activity_evidence (
  id bigint generated always as identity primary key,
  source_id text not null,
  kind text not null check(kind in ('moment_post','trash_talk','give_props')),
  player_id uuid not null references arcade_private.player_pass_players(id),
  target_key text not null,
  recipient_id uuid references arcade_private.player_pass_players(id),
  reaction text,
  occurred_at timestamptz not null default now(),
  unique(kind,player_id,source_id)
);
create index activity_evidence_player_day on arcade_private.activity_evidence(player_id,kind,occurred_at);
create index activity_evidence_recipient on arcade_private.activity_evidence(recipient_id,occurred_at desc);
alter table arcade_private.moment_posts enable row level security;
alter table arcade_private.moment_header enable row level security;
alter table arcade_private.activity_threads enable row level security;
alter table arcade_private.activity_comments enable row level security;
alter table arcade_private.activity_reactions enable row level security;
alter table arcade_private.activity_evidence enable row level security;
revoke all on arcade_private.moment_posts,arcade_private.moment_header,arcade_private.activity_threads,arcade_private.activity_comments,arcade_private.activity_reactions,arcade_private.activity_evidence from public,anon,authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('arcade-moments-private','arcade-moments-private',false,2097152,array['image/jpeg']) on conflict(id) do nothing;

-- Private helpers use the same active Player Pass device check as the established role RPC.
create function arcade_private.moment_player() returns uuid language sql stable security definer set search_path='' as $$
 select d.player_id from arcade_private.player_pass_devices d where d.auth_user_id=(select auth.uid()) and d.revoked_at is null limit 1
$$;
revoke all on function arcade_private.moment_player() from public,anon,authenticated;
create function public.arcade_moment_media_access(p_name text,p_op text) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=arcade_private.moment_player(); admin boolean:=false; own_path boolean;
begin
 if actor is null or p_name is null then return false; end if;
 select coalesce(bool_or(r.is_admin),false) into admin from public.arcade_my_player_pass_role() r;
 own_path:=split_part(p_name,'/',1)=(select auth.uid())::text;
 if p_op='insert' then
  return own_path and p_name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}/[0-4][.]jpg$'
   and not exists(select 1 from arcade_private.moment_posts m where m.id::text=split_part(p_name,'/',2));
 elsif p_op='select' then
  return own_path or exists(select 1 from arcade_private.moment_posts m where m.deleted_at is null and p_name=any(m.media_paths));
 elsif p_op='delete' then
  return (own_path or admin) and not exists(select 1 from arcade_private.moment_posts m where m.deleted_at is null and p_name=any(m.media_paths));
 end if;
 return false;
end $$;
revoke all on function public.arcade_moment_media_access(text,text) from public,anon;
grant execute on function public.arcade_moment_media_access(text,text) to authenticated;
create policy moments_verified_upload on storage.objects for insert to authenticated with check
(bucket_id='arcade-moments-private' and public.arcade_moment_media_access(name,'insert'));
create policy moments_verified_download on storage.objects for select to authenticated using
(bucket_id='arcade-moments-private' and public.arcade_moment_media_access(name,'select'));
create policy moments_owner_cleanup on storage.objects for delete to authenticated using
(bucket_id='arcade-moments-private' and public.arcade_moment_media_access(name,'delete'));

-- Only the validated server Edge function can register public news/award threads.
create function public.arcade_activity_register(p_key text,p_recipient text) returns boolean
language plpgsql security definer set search_path='' as $$
declare recipient uuid;
begin
 if p_key is null or p_key !~ '^(news|award):[A-Za-z0-9:_-]{1,175}$' then return false; end if;
 if p_recipient is not null then
  select id into recipient from arcade_private.player_pass_players where iscored_handle=p_recipient;
  if recipient is null then return false; end if;
 end if;
 insert into arcade_private.activity_threads(target_key,recipient_id) values(p_key,recipient) on conflict do nothing;
 return exists(select 1 from arcade_private.activity_threads where target_key=p_key and recipient_id is not distinct from recipient);
end $$;
revoke all on function public.arcade_activity_register(text,text) from public,anon,authenticated;
grant execute on function public.arcade_activity_register(text,text) to service_role;

create function public.arcade_moments_action(p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=arcade_private.moment_player(); auth_id uuid:=(select auth.uid()); handle text;
 admin boolean:=false; post_id uuid; comment_id uuid; k text; recipient uuid; post arcade_private.moment_posts%rowtype;
 title_text text; story_text text; msg text; reaction_text text; existing_reaction text; event_day date;
 paths text[]:='{}'; object_name text; fingerprints text[]:='{}'; fingerprint text; etag text; result jsonb;
 offset_n int; year_n int; search_text text; inserted_count int; cutoff_day date:=(now() at time zone 'America/New_York')::date;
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
  select coalesce(jsonb_agg(data.row_data order by data.event_day desc,data.created_at desc,data.id),'[]') into result
  from (
   select m.id,m.event_day,m.created_at,
    jsonb_build_object('id',m.id,'player',p.iscored_handle,'title',m.title,'story',m.story,'event_day',m.event_day,'created_at',m.created_at,'photos',m.media_paths,'can_edit',(m.player_id=actor or admin)) row_data
   from arcade_private.moment_posts m join arcade_private.player_pass_players p on p.id=m.player_id
   where m.deleted_at is null and (year_n is null or extract(year from m.event_day)=year_n)
    and (search_text='' or strpos(lower(m.title||' '||m.story||' '||p.iscored_handle),lower(search_text))>0)
   order by m.event_day desc,m.created_at desc,m.id limit 25 offset offset_n
  ) data;
  return jsonb_build_object('ok',true,'player',handle,'admin',admin,'items',result);
 end if;
 if p_action in ('post','edit','delete') then
  post_id:=(p_payload->>'id')::uuid;
  if post_id is null then raise exception 'Missing post ID'; end if;
  select * into post from arcade_private.moment_posts m where m.id=post_id for update;
  if p_action='post' and post.id is not null then
   if post.player_id=actor and post.deleted_at is null then return jsonb_build_object('ok',true,'id',post_id); end if;
   raise exception 'Post ID already used' using errcode='42501';
  end if;
  if p_action<>'post' and (post.id is null or post.deleted_at is not null or (post.player_id<>actor and not admin)) then raise exception 'Post unavailable' using errcode='42501'; end if;
  if p_action='delete' then
   update arcade_private.moment_posts set deleted_at=now() where id=post_id;
   return jsonb_build_object('ok',true,'photos',post.media_paths);
  end if;
  title_text:=btrim(coalesce(p_payload->>'title',''));
  story_text:=btrim(coalesce(p_payload->>'story',''));
  event_day:=(p_payload->>'event_day')::date;
  if event_day is null or event_day>cutoff_day or event_day<date '1900-01-01' or length(title_text)>100 or length(story_text)>2000 then raise exception 'Invalid title, story or date'; end if;
  if p_action='edit' then
   if title_text||story_text='' and cardinality(post.media_paths)=0 then raise exception 'Enter a story or add a photo'; end if;
   update arcade_private.moment_posts set title=title_text,story=story_text,event_day=arcade_moments_action.event_day,updated_at=now() where id=post_id;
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
  insert into arcade_private.moment_posts(id,player_id,title,story,event_day,media_paths)
   values(post_id,actor,title_text,story_text,event_day,paths);
  k:='moment:'||post_id::text;
  insert into arcade_private.activity_threads(target_key,recipient_id) values(k,actor);
  fingerprint:=md5(jsonb_build_array(lower(title_text),lower(story_text),event_day,(select coalesce(jsonb_agg(x order by x),'[]') from unnest(fingerprints) x))::text);
  insert into arcade_private.activity_evidence(source_id,kind,player_id,target_key,recipient_id)
   values(fingerprint,'moment_post',actor,k,actor) on conflict do nothing;
  return jsonb_build_object('ok',true,'id',post_id);
 end if;
 if p_action='alerts' then
  select coalesce(jsonb_agg(row_data order by occurred_at desc),'[]') into result
  from (select e.occurred_at,jsonb_build_object('id',e.id,'kind',e.kind,'actor',p.iscored_handle,'target',e.target_key,'date',e.occurred_at,'reaction',e.reaction) row_data
   from arcade_private.activity_evidence e join arcade_private.player_pass_players p on p.id=e.player_id
   where e.recipient_id=actor and e.player_id<>actor and e.kind in ('trash_talk','give_props')
   and (e.target_key not like 'moment:%' or exists(select 1 from arcade_private.moment_posts m where 'moment:'||m.id::text=e.target_key and m.deleted_at is null))
   order by e.occurred_at desc limit 80) data;
  return jsonb_build_object('ok',true,'items',result);
 end if;
 if p_action not in ('thread','comment','delete_comment','react','undo') then raise exception 'Invalid action'; end if;
 k:=p_payload->>'target';
 if k is null or length(k)>200 then raise exception 'Invalid discussion'; end if;
 if k like 'moment:%' then
  if not exists(select 1 from arcade_private.moment_posts m where 'moment:'||m.id::text=k and m.deleted_at is null) then raise exception 'Moment unavailable' using errcode='42501'; end if;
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
  if reaction_text is null or reaction_text not in ('heart','invader','joystick','gamepad','quarter','trophy','poop','angry') then raise exception 'Invalid reaction'; end if;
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
end $$;
revoke all on function public.arcade_moments_action(text,jsonb) from public,anon;
grant execute on function public.arcade_moments_action(text,jsonb) to authenticated;

-- Immutable evidence only: no story, comment body, photo, or user identity UUID leaves the private schema.
create function public.arcade_moments_award_evidence() returns table(
  id bigint, source_type text, source_id text, kind text, player_initials text, target_key text, recipient text, reaction text, occurred_at timestamptz
) language sql stable security definer set search_path='' as $$
 select e.id,case e.kind when 'moment_post' then 'moment_post' when 'trash_talk' then 'thread_comment' else 'thread_reaction' end,e.source_id,e.kind,p.iscored_handle,e.target_key,r.iscored_handle,e.reaction,e.occurred_at
 from arcade_private.activity_evidence e join arcade_private.player_pass_players p on p.id=e.player_id left join arcade_private.player_pass_players r on r.id=e.recipient_id order by e.id
$$;
revoke all on function public.arcade_moments_award_evidence() from public,anon,authenticated;
grant execute on function public.arcade_moments_award_evidence() to service_role;
;
