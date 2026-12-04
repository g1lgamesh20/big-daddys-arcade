import {test} from "node:test";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
const now=Date.now(),created=new Date(now-7200000).toISOString(),deadline=new Date(now-3600000).toISOString();
const duel={id:"68412b0d-d5af-4db5-9032-a35b978c3ad9",status:"awaiting_scores",challenger_name:"ALPHA",game_id:1,game_name:"Test Game",created_at:created,score_deadline:deadline};
const origin="https://g1lgamesh20.github.io", rowA={id:"123",score:0,name:"ALPHA",game:1,date:new Date(now-4000000).toISOString()},rowB={id:"124",score:99,name:"BETA",game:1,date:new Date(now-3900000).toISOString()};
let handler, authorized=true, feed=[rowA], dbDuels=[duel], calls=[];
globalThis.Deno={env:{get:k=>k==="PLAYER_PASS_OPERATOR_USER_ID"?"admin":"configured"},serve:f=>handler=f};
globalThis.fetch=async()=>new Response(JSON.stringify({scores:feed}),{status:200});
globalThis.__client={
 auth:{getUser:async()=>({data:{user:authorized?{id:"admin",is_anonymous:false,app_metadata:{providers:["github"]}}:{id:"ordinary-user",is_anonymous:false,app_metadata:{providers:["github"]}}},error:null})},
 from:()=>{const q={select:()=>q,in:()=>q,lte:()=>q,order:()=>q,limit:()=>q,eq:()=>q,then:r=>r({data:dbDuels,error:null})};return q;},
 rpc:async(name,args)=>{
  if(name==="arcade_operator_is_active_admin")return {data:true,error:null};
  if(name==="arcade_duel_operator_evidence_identity")return {data:[{challenger_name:duel.challenger_name,opponent_handle:"BETA",game_id:1,created_at:created,score_deadline:deadline,status:duel.status}],error:null};
  if(name==="arcade_duel_finalize_no_show"){calls.push(args);return {data:{ok:true,winner:args.p_challenger_score===null?null:"ALPHA",detail:"recorded"},error:null};}
  throw Error(name);
 }
};
registerHooks({resolve(specifier,context,next){if(specifier==="npm:@supabase/supabase-js@2")return {url:"data:text/javascript,export const createClient=()=>globalThis.__client",shortCircuit:true};return next(specifier,context);}});
await import("./index.ts");
async function call(body,auth="Bearer admin"){
 const response=await handler(new Request("https://example.test",{method:"POST",headers:{Origin:origin,Authorization:auth,"Content-Type":"application/json"},body:JSON.stringify(body)}));
 return {status:response.status,body:await response.json()};
}
test("operator review endpoint rejects ordinary players and confirms nothing",async()=>{
 authorized=false;const x=await call({action:"list"});assert.equal(x.status,403);authorized=true;assert.equal(calls.length,0);
});
test("due review lists exact fresh evidence and zero score normally",async()=>{
 feed=[rowA];const x=await call({action:"list"});assert.equal(x.status,200);assert.equal(x.body.duels[0].challenger.score,0);assert.equal(x.body.duels[0].opponent,null);assert.match(x.body.duels[0].announcement,/ALPHA BEATS THE GHOST/);assert.equal(calls.length,0);
});
test("confirmation requires human attestation and matching fresh score snapshot",async()=>{
 const payload={action:"confirm",duel_id:duel.id,challenger:{id:"123",score:0},opponent:null};
 let x=await call(payload);assert.equal(x.status,400);assert.equal(calls.length,0);
 x=await call({...payload,confirm_queue:true,challenger:{id:"123",score:200}});assert.equal(x.status,409);assert.equal(x.body.reason,"evidence-changed");assert.equal(calls.length,0);
 feed=[rowA,rowB];x=await call({...payload,confirm_queue:true});assert.equal(x.body.reason,"both-scores-now-available");assert.equal(calls.length,0);
 feed=[rowA];x=await call({...payload,confirm_queue:true});assert.equal(x.status,200);assert.equal(calls.length,1);assert.equal(calls[0].p_challenger_score,0);assert.equal(calls[0].p_opponent_score,null);
});
test("double no-show reviewed as no score on either side; no pre-cutoff mutation",async()=>{
 feed=[];const old=calls.length;let x=await call({action:"confirm",duel_id:duel.id,challenger:null,opponent:null,confirm_queue:true});assert.equal(x.status,200);assert.equal(calls.length,old+1);assert.equal(calls.at(-1).p_challenger_score,null);
 dbDuels=[];x=await call({action:"confirm",duel_id:duel.id,challenger:null,opponent:null,confirm_queue:true});assert.equal(x.status,409);assert.equal(calls.length,old+1);
});