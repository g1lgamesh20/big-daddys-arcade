import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
const now=Date.now(),created=new Date(now-7200000).toISOString(),deadline=new Date(now-3600000).toISOString(),future=new Date(now+3600000).toISOString();
const duel={id:"68412b0d-d5af-4db5-9032-a35b978c3ad9",status:"accepted",challenger_name:"ALPHA",game_id:1,game_name:"Test Game",created_at:created,score_deadline:deadline};
const a={id:"123",score:0,name:"ALPHA",game:1,date:new Date(now-4000000).toISOString()},b={id:"124",score:99,name:"BETA",game:1,date:new Date(now-3900000).toISOString()};
let handler,duels=[duel],feed=[a],outbox=[],rpcCalls=[],providerCalls=[],updates=[];
const event={event_key:"duel-public:"+duel.id+":completed",event_type:"completed",duel_id:duel.id,challenger_name:"ALPHA",opponent_name:"BETA",game_name:"Test Game",challenger_score:0,opponent_score:null,winner_name:"ALPHA",resolution_type:"opponent_no_show",push_claimed_at:null,push_delivered_at:null};
globalThis.Deno={env:{get:()=> "configured"},serve:f=>handler=f};
globalThis.fetch=async(url,opts)=>{
 if(String(url).includes("iScored.info"))return new Response(JSON.stringify({scores:feed}),{status:200});
 if(String(url).includes("api.onesignal.com")){providerCalls.push(JSON.parse(opts.body));return new Response(JSON.stringify({id:"provider-fake-test"}),{status:200});}
 throw Error("unexpected fetch");
};
globalThis.__client={
 from:table=>{let set=null;const q={select:()=>q,in:()=>q,order:()=>q,limit:()=>q,eq:()=>q,is:()=>q,or:()=>q,update:v=>{set=v;return q},maybeSingle:async()=>{updates.push(set);if(set?.push_delivered_at)outbox=[];return {data:{event_key:event.event_key},error:null}},then:r=>r({data:table==="arcade_duels"?duels:outbox,error:null})};return q;},
 rpc:async(name,args)=>{
  if(name==="arcade_duel_worker_authorize"||name==="arcade_operator_is_active_admin")return {data:true,error:null};
  if(name==="arcade_duel_operator_evidence_identity")return {data:[{challenger_name:duel.challenger_name,opponent_handle:"BETA",game_id:1,created_at:created,score_deadline:duels[0].score_deadline,status:duels[0].status}],error:null};
  if(name==="arcade_duel_claim_countdown")return {data:[],error:null};
  if(name==="arcade_duel_claim_progress")return {data:null,error:null};
  rpcCalls.push({name,args});
  if(name==="arcade_duel_mark_awaiting_scores")return {data:true,error:null};
  if(name==="arcade_duel_finalize_verified")return {data:{ok:true},error:null};
  throw Error(name);
 }
};
registerHooks({resolve(specifier,context,next){if(specifier==="npm:@supabase/supabase-js@2")return {url:"data:text/javascript,export const createClient=()=>globalThis.__client",shortCircuit:true};return next(specifier,context);}});
await import("./index.ts");
beforeEach(()=>{duels=[duel];feed=[a];outbox=[];rpcCalls=[];providerCalls=[];updates=[];});
async function invoke(dry){const token="1234567890:"+"a".repeat(32)+":"+(dry?"1":"0")+":"+"b".repeat(64);const res=await handler(new Request("https://example.test",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({dry_run:dry})}));return {status:res.status,body:await res.json()};}
test("worker leaves future incomplete duel open; no cutoff or push",async()=>{
 duels=[{...duel,score_deadline:future}];feed=[a];let x=await invoke(false);assert.equal(x.body.results[0].status,"awaiting-scores");assert.equal(rpcCalls.length,0);assert.equal(providerCalls.length,0);
});
test("worker dry run is no-write and at cutoff holds for manual queue review",async()=>{
 duels=[duel];let x=await invoke(true);assert.equal(x.body.results[0].status,"cutoff-review-required");assert.equal(rpcCalls.length,0);
 x=await invoke(false);assert.equal(x.body.results[0].status,"cutoff-review-required");assert.equal(rpcCalls.at(-1).name,"arcade_duel_mark_awaiting_scores");assert.equal(providerCalls.length,0);
});
test("late second approved score completes normally from awaiting_scores",async()=>{
 duels=[{...duel,status:"awaiting_scores"}];feed=[a,b];const x=await invoke(false);assert.equal(x.body.results[0].status,"completed");assert.equal(rpcCalls.at(-1).name,"arcade_duel_finalize_verified");assert.equal(rpcCalls.at(-1).args.p_challenger_score,0);
});
test("reviewed no-show outbox sends once to established audience and persists provider ID",async()=>{
 duels=[];outbox=[event];const x=await invoke(false);assert.equal(x.body.results[0].push,"provider-accepted");assert.deepEqual(providerCalls[0].included_segments,["All"]);assert.match(providerCalls[0].contents.en,/ALPHA BEATS THE GHOST/);assert.match(providerCalls[0].idempotency_key,/^[0-9a-f-]{36}$/);assert.equal(updates.at(-1).push_provider_id,"provider-fake-test");
 await invoke(false);assert.equal(providerCalls.length,1);
});