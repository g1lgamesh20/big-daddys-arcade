import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const files=["personal-push-current-medals.js","personal-push-medal-recipient.js","personal-push-props-items-verifier.js"],urls={};
for(const path of files){
 let code=await readFile(new URL("../"+path,import.meta.url),"utf8");
 for(const [p,url] of Object.entries(urls))code=code.replaceAll('"./'+p+'"',JSON.stringify(url));
 urls[path]="data:text/javascript,"+encodeURIComponent(code);
}
const {verifyPropsDigestItems:verify}=await import(urls["personal-push-props-items-verifier.js"]);
const {buildCurrentMedalIndex}=await import(urls["personal-push-current-medals.js"]);
const owner="11111111-1111-4111-8111-111111111111";
const digest={digest_id:7,recipient_player_id:owner,props_count:1};
const item={outbox_id:5,event_key:"medal-props:reaction-event:9",score_id:42,recipient_player_id:owner};
const reaction={id:9,reaction_id:3,score_id:42,player_initials:"VJG",event_action:"add",new_reaction:"props"};
const medalIndex=buildCurrentMedalIndex({scores:[
 {id:42,name:"DON",game:1,gameName:"Galaga",score:1000},
 {id:43,name:"VJG",game:1,gameName:"Galaga",score:900},
 {id:44,name:"AAA",game:1,gameName:"Galaga",score:800}
]},{trustedSource:true});
function mock({items=[item],source=reaction,latest=[reaction],ownerRows=[{player_id:owner,iscored_handle:"DON"}]}={}){
 const calls=[];return {calls,rpc:async(name)=>{
  calls.push(name);return {data:name==="arcade_personal_push_props_items"?items:ownerRows,error:null};
 },from:table=>{calls.push(table);return {select:()=>({eq:(key)=>({
  maybeSingle:async()=>({data:source,error:null}),
  order:()=>({limit:async()=>({data:latest,error:null})})
 })})}}};
}
const args={digest,medalIndex,sourceVerified:true,enabled:true};
test("disabled and unverified source never read database",async()=>{
 const d=mock();assert.equal((await verify({...args,db:d,enabled:false})).verified,false);
 assert.equal((await verify({...args,db:d,sourceVerified:false})).verified,false);
 assert.equal(d.calls.length,0);
});
test("current reaction and current medal holder pass",async()=>{
 const d=mock();assert.deepEqual(await verify({...args,db:d}),{verified:true,reason:"items-current"});
 assert.equal(d.calls.filter(x=>x==="arcade_reaction_events").length,2);
});
test("missing digest item or malformed event key blocks",async()=>{
 assert.equal((await verify({...args,db:mock({items:[]})})).verified,false);
 assert.equal((await verify({...args,db:mock({items:[{...item,event_key:"bad"}]})})).verified,false);
});
test("removed or replaced reaction blocks",async()=>{
 assert.equal((await verify({...args,db:mock({source:{...reaction,event_action:"remove"}})})).verified,false);
 assert.equal((await verify({...args,db:mock({latest:[{...reaction,id:10,event_action:"remove"}]})})).verified,false);
});
test("changed owner and self Props block",async()=>{
 assert.equal((await verify({...args,db:mock({ownerRows:[]})})).verified,false);
 assert.equal((await verify({...args,db:mock({source:{...reaction,player_initials:"DON"}})})).verified,false);
});

test("latest reaction identity mismatch is rejected",async()=>{
 for(const latest of [
  [{...reaction,score_id:43}],
  [{...reaction,player_initials:"AAA"}],
  [{...reaction,reaction_id:4}],
  [{...reaction,new_reaction:"different"}]
 ]){
  assert.equal((await verify({...args,db:mock({latest})})).verified,false);
 }
});
