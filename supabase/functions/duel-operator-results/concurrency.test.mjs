import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {verifyOperatorScores} from "./verification.ts";
import {completedRoast} from "./roast.ts";

const id="00000000-0000-4000-8000-000000000123";
const key=`duel-public:${id}:completed`;
const duel={id,status:"accepted",challenger_name:"FO",game_id:50217,
 game_name:"Angler Dangler",created_at:"2026-12-04T01:00:00Z",
 score_deadline:"2026-12-11T05:00:00Z"};
const scores=[
 {id:1,name:"FO",game:50217,score:11400,date:"2026-12-10 22:59:58"},
 {id:2,name:"RDG",game:50217,score:200,date:"2026-12-10 22:59:59"}
];
const event={event_key:key,event_type:"completed",duel_id:id,
 challenger_name:"FO",opponent_name:"RDG",game_name:"Angler Dangler",
 challenger_score:11400,opponent_score:200,winner_name:"FO",
 push_claimed_at:null,push_delivered_at:null};

function makeEnvironment({providerFails=false}={}){
 let handler;
 const state={claimed:false,delivered:false,providerCalls:0,finalizations:0,
  claimAttempts:0,mutationCalls:0,providerKeys:[]};
 const db={
  auth:{getUser:async()=>({data:{user:{id:"operator",is_anonymous:false,
   app_metadata:{providers:["github"]}}},error:null})},
  async rpc(name){
   if(name==="arcade_operator_is_active_admin")return {data:true};
   if(name==="arcade_duel_operator_evidence_identity")return {data:[{challenger_name:"FO",opponent_handle:"RDG",game_id:50217,created_at:duel.created_at,score_deadline:duel.score_deadline,status:"accepted"}],error:null};
   if(name==="arcade_duel_finalize_verified"){
    state.finalizations++;
    return {data:{ok:true},error:null};
   }
   throw Error("unexpected RPC "+name);
  },
  from(table){
   const conditions=[];
   let updatePayload=null;
   const query={
    // PostgREST builders are thenable even without .select().maybeSingle().
    then(resolve,reject){return query.maybeSingle().then(resolve,reject)},
    select(){return query},
    eq(k,v){conditions.push([k,v]);return query},
    is(k,v){conditions.push([k,v]);return query},
    update(payload){updatePayload=payload;return query},
    async maybeSingle(){
     if(table==="arcade_duels")return {data:duel,error:null};
     if(table!=="arcade_duel_public_events")throw Error("unknown table");
     if(!updatePayload){
      if(conditions.some(([k,v])=>k==="event_type"&&v==="accepted"))
       return {data:{opponent_name:"RDG"},error:null};
      return {data:{...event,push_claimed_at:state.claimed?"2026-12-11T14:00:00Z":null,
       push_delivered_at:state.delivered?"2026-12-11T14:00:01Z":null},error:null};
     }
     state.mutationCalls++;
     if(Object.hasOwn(updatePayload,"push_claimed_at")){
      state.claimAttempts++;
      // Atomic compare-and-set: no await between checking and setting.
      if(state.claimed||state.delivered)return {data:null,error:null};
      state.claimed=true;
      return {data:{event_key:key},error:null};
     }
     if(Object.hasOwn(updatePayload,"push_delivered_at")){
      state.delivered=true;
      return {data:{event_key:key},error:null};
     }
     throw Error("unexpected mutation");
    }
   };
   return query;
  }
 };
 const fetch=async(url,options)=>{
  if(String(url).includes("iScored.info"))return {ok:true,json:async()=>({scores})};
  if(String(url).includes("onesignal.com")){
   state.providerCalls++;
   state.providerKeys.push(JSON.parse(options.body).idempotency_key);
   if(providerFails)throw Error("simulated provider timeout");
   return {ok:true,json:async()=>({id:"provider-123"})};
  }
  throw Error("unexpected fetch");
 };
 const source=readFileSync(new URL("./index.ts",import.meta.url),"utf8")
  .replace(/^import .*;\n/gm,"");
 class FutureDate extends Date{static now(){return Date.parse("2026-12-11T14:00:00Z")}}
 runInNewContext(stripTypeScriptTypes(source),{
  createClient:()=>db,verifyOperatorScores,completedRoast,fetch,
  Deno:{env:{get:k=>({SUPABASE_URL:"https://example.test",
   SUPABASE_SERVICE_ROLE_KEY:"test",PLAYER_PASS_OPERATOR_USER_ID:"operator",
   ONESIGNAL_APP_ID:"test",ONESIGNAL_REST_API_KEY:"test"}[k])},
   serve:fn=>{handler=fn}},
  Date:FutureDate,Response,Headers,AbortSignal,crypto,TextEncoder,console
 });
 return {handler,state};
}
async function invoke(handler){
 const req=new Request("https://example.test",{method:"POST",
  headers:{origin:"https://g1lgamesh20.github.io",authorization:"Bearer test",
   "content-type":"application/json"},
  body:JSON.stringify({duel_id:id,challenger_score:11400,
   opponent_score:200,confirm_verified:true})});
 const res=await handler(req);
 return {status:res.status,...await res.json()};
}
test("two simultaneous requests yield exactly one OneSignal attempt",async()=>{
 const {handler,state}=makeEnvironment();
 const responses=await Promise.all([invoke(handler),invoke(handler)]);
 assert.equal(state.providerCalls,1);
 assert.ok(state.claimAttempts >= 1 && state.claimAttempts <= 2);
 assert.equal(state.delivered,true);
 assert.ok(responses.some(r=>r.push==="provider-accepted"));
 assert.ok(responses.some(r=>r.push==="already-claimed"||
  r.push==="roast-preview-requires-review"));
 assert.equal(new Set(state.providerKeys).size,1);
});
test("provider timeout keeps claim; later retry cannot duplicate",async()=>{
 const {handler,state}=makeEnvironment({providerFails:true});
 const first=await invoke(handler);
 assert.equal(first.push,"delivery-unknown-claim-held");
 const second=await invoke(handler);
 assert.equal(state.providerCalls,1);
 assert.equal(state.claimed,true);
 assert.ok(["already-claimed","roast-preview-requires-review"].includes(second.push));
});
