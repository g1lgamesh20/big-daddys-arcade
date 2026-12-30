import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {stripTypeScriptTypes} from 'node:module';
const require=createRequire(import.meta.url);
const {collect}=require('../trophy-unlock.js');
const src=readFileSync(new URL('../personal-push-outbox-adapter.js',import.meta.url),'utf8');
const planner=await import('data:text/javascript,'+encodeURIComponent(src));
const floor='2026-12-22T00:00:00Z', now=Date.parse('2026-12-29T00:00:00Z');
const award={id:'trivia_correct_1:ABC',type:'trivia_correct_1',name:'Insert Coin',player:'ABC',date:'2026-12-28',verified_at:'2026-12-28T12:00:00Z'};
test('popup excludes other identities, historical imports, prior acknowledgments and future dates',()=>{
 const rows=[award,award,{...award,id:'other',player:'XYZ'},{...award,id:'old',verified_at:'2026-12-01T12:00:00Z'},{...award,id:'backfill',historical_backfill:true},{...award,id:'future',verified_at:'2027-01-05T12:00:00Z'},{...award,id:'monthly',type:'gotm_champion'},{...award,id:'second',verified_at:'2026-12-28T14:00:00Z'}];
 assert.deepEqual(collect(rows,'ABC',Date.parse(floor),new Set(),now).map(a=>a.id),[award.id,'second']);
 assert.deepEqual(collect(rows,'ABC',Date.parse(floor),new Set([award.id]),now).map(a=>a.id),['second']);
 assert.equal(collect(rows,'XYZ',Date.parse(floor),new Set(),now).length,1);
});
test('server trivia source validates names, cutoff and annual ID; no old replay',()=>{
 const older={...award,verified_at:'2026-12-26T12:00:00Z'};
 const annual={...award,type:'trivia_year_360',event_year:2026};
 const retro={...award,type:'trivia_streak_3',date:'2026-12-25'};
 const rows=[award,older,annual,retro,{...annual,event_year:2027},{...award,type:'made_up'},{...award,type:'trivia_streak_365'}];
 const events=planner.planVerifiedServerAwards(rows,floor,'trivia');
 assert.deepEqual(events.map(e=>e.event_key),['achievement:trivia_correct_1:ABC','achievement:trivia_year_360:ABC:2026','achievement:trivia_streak_3:ABC']);
 assert.equal(events[0].body,'You earned Insert Coin in the Hall of Legends!');
 assert.equal(planner.planVerifiedServerAwards([award],'2026-12-29T00:00:00Z','trivia').length,0);
});
test('five-year trivia award retains its stable ID but uses the regular Divine Artifact name',()=>{
 const event=planner.planVerifiedServerAwards([{...award,type:'trivia_year_platinum'}],floor,'trivia')[0];
 assert.equal(event.event_key,'achievement:trivia_year_platinum:ABC');
 assert.match(event.body,/The Trivia Immortal/);
});
test('verified hero source checks permanent id and rejects arbitrary trophy names',()=>{
 const hero={...award,type:'secret_everyday_hero',id:'secret_everyday_hero:ABC',name:'Fake'};
 assert.match(planner.planVerifiedServerAwards([hero],floor,'hero')[0].body,/Everyday Hero/);
 assert.equal(planner.planVerifiedServerAwards([{...hero,id:'wrong:ABC'},award],floor,'hero').length,0);
});
test('deployed edge planner is exactly the tested server adapter',()=>{
 assert.equal(readFileSync(new URL('../supabase/functions/personal-push-worker/award-planner.js',import.meta.url),'utf8'),src);
});
test('worker drains a batch, keeps provider targets exclusive, uses distinct push topics, and does not accept caller-supplied identity',async()=>{
 const worker=readFileSync(new URL('../supabase/functions/personal-push-worker/index.ts',import.meta.url),'utf8');
 const js=stripTypeScriptTypes(worker.replace(/^import .*;$/gm,''),{mode:'strip'});
 let handler;const sent=[],finished=[],enqueued=[];
 let validNonce=true;
 const env={PERSONAL_PUSH_WORKER_SECRET:'mock-worker-secret',SUPABASE_URL:'https://jrqzwlowxofnyqpmjgkg.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'mock-service',PERSONAL_PUSH_ACTIVATED_AT:floor,PERSONAL_PUSH_SEND_ENABLED:'true',PERSONAL_PUSH_ALLOWED_PROJECT_REF:'jrqzwlowxofnyqpmjgkg',PERSONAL_PUSH_PRODUCTION_SEND_APPROVED:'true',PERSONAL_PUSH_ACHIEVEMENT_DELIVERY_APPROVED:'true',ONESIGNAL_APP_ID:'mock-app',ONESIGNAL_REST_API_KEY:'mock-provider'};
 const events=['a','b'].map((s,i)=>({id:i+1,event_key:'achievement:test:'+s,recipient_player_id:'mock-player',kind:'achievement',title:'Trophy',body:'Earned'}));
 const activity=[{id:77,event_key:'activity:77',recipient_player_id:'mock-social-player',kind:'activity',title:'New comment',body:'A player commented on your arcade post.',target_url:'https://g1lgamesh20.github.io/big-daddys-arcade/#legends-inbox'}];
 const socialFinished=[],broadcastFinished=[],momentId='68412b0d-d5af-4db5-9032-a35b978c3ad9';
 const broadcasts=[{id:momentId,event_key:'moment-broadcast:'+momentId,recipient_player_id:'mock-author',kind:'moment_broadcast',title:'📸 EPIC MAN CAVE MOMENTS!',body:'DON posted a new picture in Epic Man Cave Moments!',target_url:'https://g1lgamesh20.github.io/big-daddys-arcade/#legends-inbox?moment='+momentId}];
 const db={async rpc(name,args){
  if(name==='arcade_personal_push_cron_claim'){const data=validNonce;validNonce=false;return {data};}
  if(name==='arcade_personal_push_scan_state')return {data:{keys:[],players:['ABC'],trivia:[award],hero:[]}};
  if(name==='arcade_duel_achievement_push_source')return {data:[]};
  if(name==='arcade_personal_push_enqueue_v2'){enqueued.push(args);return {data:'inserted'};}
  if(name==='arcade_personal_push_claim')return {data:events.length?[events.shift()]:[]};
  if(name==='arcade_activity_push_claim')return {data:activity.length?[activity.shift()]:[]};
  if(name==='arcade_moment_broadcast_claim')return {data:broadcasts.length?[broadcasts.shift()]:[]};
  if(name==='arcade_moment_broadcast_targets'){assert.equal(args.p_post_id,momentId);return {data:[{subscription_id:'mock-member-123'},{subscription_id:'mock-member-456'}]};}
  if(name==='arcade_moment_broadcast_finish'){broadcastFinished.push(args);return {data:true};}
  if(name==='arcade_activity_push_finish'){socialFinished.push(args);return {data:true};}
  if(name==='arcade_personal_push_targets')return {data:[{subscription_id:args.p_player_id==='mock-social-player'?'mock-social-456':'mock-device-123'}]};
  if(name==='arcade_personal_push_finish'){finished.push(args);return {data:true};}
  throw Error(name);
 }};
 const mockFetch=async(url,opts)=>{
  if(url.includes('raw.githubusercontent.com'))return Response.json({schema_version:1,awards:[]});
  const body=JSON.parse(opts.body);sent.push(body);return Response.json({id:'provider-'+sent.length,recipients:1});
 };
 const deno={env:{get:k=>env[k]},serve:f=>handler=f};
 Function('Deno','createClient','fetch',...Object.keys(planner),js)(deno,()=>db,mockFetch,...Object.values(planner));
 const request=headers=>new Request('https://example.com',{method:'POST',headers,body:JSON.stringify({player:'XYZ',recipient:'XYZ'})});
 assert.equal((await handler(request({}))).status,401);
 assert.equal((await handler(request({'x-worker-secret':'wrong'}))).status,401);
 const rsp=await handler(request({'x-arcade-cron-nonce':'a'.repeat(64)}));
 assert.equal(rsp.status,200);assert.equal((await rsp.json()).sent,4);
 assert.equal(sent.length,4);assert.equal(broadcastFinished.length,1);assert.equal(broadcastFinished[0].p_id,momentId);assert.equal(finished.length,2);assert.equal(socialFinished.length,1);assert.equal(socialFinished[0].p_id,77);
 assert.equal(enqueued.length,1);assert.equal(enqueued[0].p_recipient_handle,'ABC');
 assert.notEqual(sent[0].web_push_topic,sent[1].web_push_topic);
 assert.deepEqual(sent[2].include_subscription_ids,['mock-social-456']);assert.equal(sent[2].url,'https://g1lgamesh20.github.io/big-daddys-arcade/#legends-inbox');
 assert.equal(sent[3].url,'https://g1lgamesh20.github.io/big-daddys-arcade/#legends-inbox?moment='+momentId);assert.equal(sent[3].contents.en,'DON posted a new picture in Epic Man Cave Moments!');assert.equal(sent[3].big_picture,undefined);
 for(const [i,s] of sent.entries()){assert.deepEqual(s.include_subscription_ids,i===3?['mock-member-123','mock-member-456']:[i===2?'mock-social-456':'mock-device-123']);assert.equal(s.idempotency_key,s.web_push_topic);assert.equal(s.enable_frequency_cap,false);assert.equal(s.included_segments,undefined);}
 assert.equal((await handler(request({'x-arcade-cron-nonce':'a'.repeat(64)}))).status,401);
});

test('verified Moments achievement is eligible for one recipient-only trophy push',()=>{
 const row={id:'moments_submission:ABC:1',type:'moments_submission',name:'For the Record',player:'ABC',date:'2026-12-30',verified_at:'2026-12-30T12:00:00Z',verification_method:'server_verified_player_pass_moments'};
 const events=planner.planCommittedVerifiedLedgerAchievements({ledger:{schema_version:1,awards:[row]},cutoff:floor});
 assert.equal(events.length,1);assert.equal(events[0].recipient_handle,'ABC');assert.equal(events[0].event_key,'achievement:'+row.id);
});
