import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const files=["personal-push-current-medals.js","personal-push-medal-recipient.js",
"personal-push-props-items-verifier.js","personal-push-preference-resolver.js",
"personal-push-props-recipient.js","personal-push-props-delivery-decision.js",
"personal-push-props-pre-send.js"],urls={};
for(const path of files){
 let code=await readFile(new URL("../"+path,import.meta.url),"utf8");
 for(const [p,url] of Object.entries(urls))code=code.replaceAll('"./'+p+'"',JSON.stringify(url));
 urls[path]="data:text/javascript,"+encodeURIComponent(code);
}
const {prepareVerifiedPropsDigest:prepare}=await import(urls["personal-push-props-pre-send.js"]);
const {buildCurrentMedalIndex}=await import(urls["personal-push-current-medals.js"]);
const owner="11111111-1111-4111-8111-111111111111";
const digest={digest_id:7,recipient_player_id:owner,props_count:1};
const medalIndex=buildCurrentMedalIndex({scores:[
 {id:42,name:"DON",game:1,gameName:"Galaga",score:1000},
 {id:43,name:"VJG",game:1,gameName:"Galaga",score:900}
]},{trustedSource:true});
const reaction={id:9,reaction_id:3,score_id:42,player_initials:"VJG",event_action:"add",new_reaction:"props"};
const item={outbox_id:5,event_key:"medal-props:reaction-event:9",score_id:42,recipient_player_id:owner};
function mock({items=[item],source=reaction,latest=[reaction],preference=true,targets=[{subscription_id:"12345678-abcd"}],ownerRows=[{player_id:owner,iscored_handle:"DON"}]}={}){
 const calls=[];
 return {calls,rpc:async(name)=>{
  calls.push(name);
  if(name==="arcade_personal_push_props_items")return {data:items,error:null};
  if(name==="arcade_personal_push_medal_owner")return {data:ownerRows,error:null};
  if(name==="arcade_personal_push_preference")return {data:preference,error:null};
  if(name==="arcade_personal_push_targets")return {data:targets,error:null};
  return {data:null,error:{message:"unknown"}};
 },from:()=>({select:()=>({eq:()=>({
  maybeSingle:async()=>({data:source,error:null}),
  order:()=>({limit:async()=>({data:latest,error:null})})
 })})})};
}
const args={digest,medalIndex,sourceVerified:true,enabled:true};
test("feature off or unverified source does not read DB",async()=>{
 const db=mock();assert.equal((await prepare({...args,db,enabled:false})).send,false);
 assert.equal((await prepare({...args,db,sourceVerified:false})).send,false);
 assert.deepEqual(db.calls,[]);
});
test("fully verified Props digest is eligible with one target",async()=>{
 const db=mock(),result=await prepare({...args,db});
 assert.equal(result.send,true);assert.deepEqual(result.targets,["12345678-abcd"]);
 assert.deepEqual(db.calls,["arcade_personal_push_props_items","arcade_personal_push_medal_owner",
 "arcade_personal_push_preference","arcade_personal_push_targets"]);
});
test("removed Props fails before recipient preference or targets",async()=>{
 const db=mock({latest:[{...reaction,id:10,event_action:"remove"}]});
 assert.equal((await prepare({...args,db})).send,false);
 assert.deepEqual(db.calls,["arcade_personal_push_props_items"]);
});
test("missing preference blocks target lookup",async()=>{
 const db=mock({preference:null});assert.equal((await prepare({...args,db})).send,false);
 assert.ok(!db.calls.includes("arcade_personal_push_targets"));
});
test("missing targets and changed medal owner fail closed",async()=>{
 assert.equal((await prepare({...args,db:mock({targets:[]})})).send,false);
 assert.equal((await prepare({...args,db:mock({ownerRows:[]})})).send,false);
});
