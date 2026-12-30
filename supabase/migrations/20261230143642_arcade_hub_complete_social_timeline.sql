-- Read-only verified community timeline; no evidence, award, notification, or ownership changes.
create or replace function public.arcade_hub_social_page(p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=arcade_private.moment_player(); result jsonb; total integer; start_n integer:=greatest(0,coalesce(p_offset,0));
begin
 if (select auth.uid()) is null or actor is null then raise exception 'Verified Player Pass required' using errcode='42501'; end if;
 with activities as (
  select 'score-comment:'||c.id::text as id,'comment'::text as kind,'score:'||c.score_id::text as target,
   c.player_initials::text as actor,null::text as recipient,c.message::text as message,null::text as reaction,c.created_at as date,null::text as title,null::jsonb as discussion
  from public.arcade_comments c where not c.is_hidden
  union all
  select 'score-props:'||r.id::text,'props','score:'||r.score_id::text,r.player_initials,null,null,r.reaction,coalesce(r.updated_at,r.created_at),null,null
  from public.arcade_reactions r
  union all
  select 'community:'||c.id::text,'community','community:'||c.id::text,c.player_initials,null,c.message,null,c.created_at,null,null
  from public.arcade_community_comments c where not c.is_hidden
  union all
  select 'thread-comment:'||c.id::text,'comment',c.target_key,p.iscored_handle,recipient.iscored_handle,c.message,null,c.created_at,
   m.title,null
  from arcade_private.activity_comments c join arcade_private.player_pass_players p on p.id=c.player_id
  join arcade_private.activity_threads t on t.target_key=c.target_key
  left join arcade_private.player_pass_players recipient on recipient.id=t.recipient_id
  left join arcade_private.moment_posts m on c.target_key like 'moment%:%' and m.id::text=split_part(c.target_key,':',2)
  where c.deleted_at is null and arcade_private.moment_target_available(c.target_key)
    and (c.target_key not like 'community:%' or exists(select 1 from public.arcade_community_comments parent where 'community:'||parent.id::text=c.target_key and not parent.is_hidden))
  union all
  select 'thread-props:'||r.target_key||':'||p.iscored_handle,'props',r.target_key,p.iscored_handle,recipient.iscored_handle,null,r.reaction,r.updated_at,m.title,null
  from arcade_private.activity_reactions r join arcade_private.player_pass_players p on p.id=r.player_id
  join arcade_private.activity_threads t on t.target_key=r.target_key
  left join arcade_private.player_pass_players recipient on recipient.id=t.recipient_id
  left join arcade_private.moment_posts m on r.target_key like 'moment%:%' and m.id::text=split_part(r.target_key,':',2)
  where arcade_private.moment_target_available(r.target_key)
    and (r.target_key not like 'community:%' or exists(select 1 from public.arcade_community_comments parent where 'community:'||parent.id::text=r.target_key and not parent.is_hidden))
  union all
  select 'moment:'||m.id::text,'moment','moment:'||m.id::text,p.iscored_handle,null,left(m.story,160),null,m.created_at,m.title,arcade_private.moment_thread_preview('moment:'||m.id::text)
  from arcade_private.moment_posts m join arcade_private.player_pass_players p on p.id=m.player_id where m.deleted_at is null
 ), page as (select * from activities order by date desc,id desc limit 101 offset start_n)
 select coalesce(jsonb_agg(to_jsonb(x) order by x.date desc,x.id desc),'[]'::jsonb),count(*) into result,total from page x;
 -- Do not return internal player UUIDs (including in synthetic reaction row keys).
 select coalesce(jsonb_agg(case when z->>'id' like 'thread-props:%' then jsonb_set(z,'{id}',to_jsonb('thread-props:'||(z->>'target')||':'||(z->>'actor'))) else z end order by ord),'[]') into result
 from jsonb_array_elements(result) with ordinality as q(z,ord) where ord<=100;
 return jsonb_build_object('ok',true,'items',result,'more',total>100);
end $$;
revoke all on function public.arcade_hub_social_page(integer) from public,anon,authenticated;
grant execute on function public.arcade_hub_social_page(integer) to authenticated;
