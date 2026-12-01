import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const files=["personal-push-score-source-preflight.js","personal-push-current-medals.js",
"personal-push-medal-recipient.js","personal-push-props-items-verifier.js",
"personal-push-preference-resolver.js","personal-push-props-recipient.js",
"personal-push-props-delivery-decision.js","personal-push-props-pre-send.js",
"personal-push-props-source-gate.js"],urls={};
for(const path of files){
 let code=await readFile(new URL("../"+path,import.meta.url),"utf8");
 for(const [p,url] of Object.entries(urls))code=code.replaceAll('"./'+p+'"',JSON.stringify(url));
 urls[path]="data:text/javascript,"+encodeURIComponent(code);
}
const {preparePropsDigestFromCurrentScores:prepare}=await import(urls["personal-push-props-source-gate.js"]);
const owner="11111111-1111-4111-8111-111111111111";
const digest={digest_id:7,recipient_player_id:owner,props_count:1};
const currentScores={scores:[
 {id:42,name:"DON",game:1,gameName:"Galaga",score:1000},
 {id:43,name:"VJG",game:1,gameName:"Galaga",score:900}
]};
const scoreSource={sourceUrl:"https://www.iscored.info/api/G1LGAMESH/getAllScores",
 fetchedAt:"2026-12-01T20:00:00Z",now:"2026-12-01T20:01:00Z",
 approvalSemanticsConfirmed:true};
const reaction={id:9,reaction_id:3,score_id:42,player_initials:"VJG",event_action:"add",new_reaction:"props"};
function db(){
 const calls=[];
 return {calls,rpc:async name=>{
  calls.push(name);
  const data=name==="arcade_personal_push_props_items"?
   [{outbox_id:5,event_key:"medal-props:reaction-event:9",score_id:42,recipient_player_id:owner}]:
   name==="arcade_personal_push_medal_owner"?[{player_id:owner,iscored_handle:"DON"}]:
   name==="arcade_personal_push_preference"?true:
   name==="arcade_personal_push_targets"?[{subscription_id:"12345678-abcd"}]:null;
  return {data,error:null};
 },from:()=>({select:()=>({eq:()=>({
  maybeSingle:async()=>({data:reaction,error:null}),
  order:()=>({limit:async()=>({data:[reaction],error:null})})
 })})})};
}
test("disabled mode never reads DB",async()=>{
 const d=db(),r=await prepare({db:d,digest,currentScores,scoreSource});
 assert.equal(r.send,false);assert.deepEqual(d.calls,[]);
});
test("fresh complete source and current medal can authorize pure pre-send decision",async()=>{
 const d=db(),r=await prepare({db:d,digest,currentScores,scoreSource,enabled:true});
 assert.equal(r.send,true);assert.equal(r.targets.length,1);
});
test("unconfirmed approval, stale source and incomplete payload block before DB",async()=>{
 for(const patch of [
  {scoreSource:{...scoreSource,approvalSemanticsConfirmed:false}},
  {scoreSource:{...scoreSource,now:"2026-12-01T21:00:00Z"}},
  {currentScores:{scores:[]}},
  {scoreSource:{...scoreSource,sourceUrl:"https://evil.example/api/G1LGAMESH/getAllScores"}}
 ]){
  const d=db(),r=await prepare({db:d,digest,currentScores,scoreSource,enabled:true,...patch});
  assert.equal(r.send,false);assert.deepEqual(d.calls,[]);
 }
});
test("displaced medal blocks before recipient preference lookup",async()=>{
 const d=db(),r=await prepare({db:d,digest,scoreSource,enabled:true,
 currentScores:{scores:[
  {id:42,name:"DON",game:1,gameName:"Galaga",score:1000},
  {id:44,name:"DON",game:1,gameName:"Galaga",score:2000},
  {id:45,name:"VJG",game:1,gameName:"Galaga",score:1800}
 ]}});
 assert.equal(r.send,false);assert.ok(!d.calls.includes("arcade_personal_push_preference"));
});

test("metadata cannot replace score payload or trusted origin",async()=>{
 const d=db();
 const r=await prepare({db:d,digest,currentScores:{scores:[]},
  scoreSource:{...scoreSource,payload:currentScores,
   expectedOrigin:"https://evil.example",sourceUrl:"https://evil.example/api/G1LGAMESH/getAllScores"},
  enabled:true});
 assert.equal(r.send,false);assert.deepEqual(d.calls,[]);
});
