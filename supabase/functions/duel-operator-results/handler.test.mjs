import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {verifyOperatorScores} from "./verification.ts";
import {completedRoast} from "./roast.ts";

const id="00000000-0000-4000-8000-000000000123";
const duel={id,status:"accepted",challenger_name:"FO",game_id:50217,
 game_name:"Angler Dangler",created_at:"2026-12-04T01:00:00Z",
 score_deadline:"2026-12-11T05:00:00Z",opponent_player_id:id};
const scores=[
 {id:1,name:"FO",game:50217,score:11400,date:"2026-12-10 22:59:58"},
 {id:2,name:"RDG",game:50217,score:200,date:"2026-12-10 22:59:59"}];

function buildHandler(rows=scores){
 const calls=[];
 let handler;
 const db={
  auth:{getUser:async()=>({data:{user:{id:"operator",is_anonymous:false,
   app_metadata:{providers:["github"]}}},error:null})},
  rpc:async(name)=>{
   calls.push(name);
   if(name==="arcade_duel_operator_evidence_identity")return {data:[{challenger_name:"FO",opponent_handle:"RDG",game_id:50217,created_at:duel.created_at,score_deadline:duel.score_deadline,status:"accepted"}],error:null};
   if(name!=="arcade_operator_is_active_admin")
    throw Error("MUTATING RPC MUST NEVER BE CALLED IN DRY RUN");
   return {data:true};
  },
  from(table){
   calls.push("read:"+table);
   let criteria=[];
   const query={
    select(){return query},
    eq(key,value){criteria.push([key,value]);return query},
    async maybeSingle(){
     if(table==="arcade_duels")return {data:duel,error:null};
     if(table==="arcade_duel_public_events")
      return {data:{opponent_name:"RDG"},error:null};
     throw Error("unexpected table");
    },
    update(){throw Error("MUTATION MUST NEVER BE CALLED")}
   };
   return query;
  }
 };
 const source=readFileSync(new URL("./index.ts",import.meta.url),"utf8")
  .replace(/^import .*;\n/gm,"");
 const js=stripTypeScriptTypes(source);
 class FutureDate extends Date{static now(){return Date.parse("2026-12-11T14:00:00Z")}}
 const fakeFetch=async url=>{
  calls.push("fetch:"+url);
  if(!String(url).includes("iScored.info"))throw Error("NO PUSH ALLOWED");
  return {ok:true,json:async()=>({scores:rows})};
 };
 runInNewContext(js,{
  createClient:()=>db,verifyOperatorScores,completedRoast,
  Deno:{env:{get:key=>({SUPABASE_URL:"https://example.test",
    SUPABASE_SERVICE_ROLE_KEY:"test",PLAYER_PASS_OPERATOR_USER_ID:"operator"}[key])},
    serve:fn=>{handler=fn}},
  fetch:fakeFetch,Date:FutureDate,Response,Headers,AbortSignal,crypto,TextEncoder,
  console
 });
 return {handler,calls};
}
async function invoke(handler,body){
 const req=new Request("https://example.test",{method:"POST",
  headers:{origin:"https://g1lgamesh20.github.io",authorization:"Bearer test",
   "content-type":"application/json"},body:JSON.stringify({duel_id:id,
   challenger_score:11400,opponent_score:200,confirm_verified:true,
   dry_run:true,...body})});
 const response=await handler(req);
 return {status:response.status,body:await response.json()};
}
test("full handler dry-run verifies evidence and previews roast without mutation or push",async()=>{
 const {handler,calls}=buildHandler();
 const result=await invoke(handler,{});
 assert.equal(result.status,200);
 assert.equal(result.body.decision,"READY_FOR_OPERATOR_REVIEW");
 assert.equal(result.body.announcement.outcome,"challenger_win");
 assert.deepEqual(Array.from(result.body.score_ids),["1","2"]);
 assert.ok(!calls.some(x=>x.includes("finalize")||x.includes("onesignal")));
});
test("missing approval holds and cannot finalize",async()=>{
 const {handler,calls}=buildHandler(scores.slice(0,1));
 const result=await invoke(handler,{});
 assert.equal(result.status,409);
 assert.equal(result.body.reason,"awaiting-approval-reconciliation");
 assert.ok(!calls.some(x=>x.includes("finalize")||x.includes("onesignal")));
});
test("manually altered score fails closed",async()=>{
 const {handler,calls}=buildHandler();
 const result=await invoke(handler,{challenger_score:99999});
 assert.equal(result.status,409);
 assert.equal(result.body.reason,"scores-do-not-match-iscored");
 assert.ok(!calls.some(x=>x.includes("finalize")||x.includes("onesignal")));
});
test("operator confirmation required even for dry-run",async()=>{
 const {handler,calls}=buildHandler();
 const result=await invoke(handler,{confirm_verified:false});
 assert.equal(result.status,400);
 assert.ok(!calls.some(x=>x.includes("finalize")||x.includes("onesignal")));
});
