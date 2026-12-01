import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const medalCode=await readFile(new URL("../personal-push-current-medals.js",import.meta.url),"utf8");
const medalUrl="data:text/javascript,"+encodeURIComponent(medalCode);
const code=(await readFile(new URL("../personal-push-medal-recipient.js",import.meta.url),"utf8"))
 .replace('"./personal-push-current-medals.js"',JSON.stringify(medalUrl));
const {resolveCurrentMedalRecipient:resolve}=await import("data:text/javascript,"+encodeURIComponent(code));
const owner="11111111-1111-4111-8111-111111111111";
const other="22222222-2222-4222-8222-222222222222";
const {buildCurrentMedalIndex}=await import(medalUrl);
const index=buildCurrentMedalIndex({scores:[
 {id:42,name:"DON",game:1,gameName:"Galaga",score:1000},
 {id:43,name:"VJG",game:1,gameName:"Galaga",score:900},
 {id:44,name:"POD",game:1,gameName:"Galaga",score:800},
 {id:45,name:"AAA",game:1,gameName:"Galaga",score:700}
]},{trustedSource:true});
function mock(rows=[{id:owner,iscored_handle:"DON"}],error=null){
 const calls=[];
 const db={schema:name=>(calls.push(["schema",name]),{
   from:table=>(calls.push(["from",table]),{
    select:columns=>(calls.push(["select",columns]),{
     eq:(key,value)=>(calls.push(["eq",key,value]),{
      limit:async()=>({data:rows,error})
     })
    })
   })
 })};
 return {db,calls};
}
const args={medalIndex:index,scoreId:42,expectedPlayerId:owner,sourceVerified:true,enabled:true};
test("off by default does not query",async()=>{
 const {db,calls}=mock();assert.equal((await resolve({...args,db,enabled:false})).verified,false);
 assert.equal(calls.length,0);
});
test("unverified source does not query",async()=>{
 const {db,calls}=mock();assert.equal((await resolve({...args,db,sourceVerified:false})).verified,false);
 assert.equal(calls.length,0);
});
test("current medal owner resolves to exact private Player Pass ID",async()=>{
 const {db,calls}=mock();const result=await resolve({...args,db});
 assert.equal(result.verified,true);assert.equal(result.medal.ownerPlayerId,owner);
 assert.deepEqual(calls,[["schema","arcade_private"],["from","player_pass_players"],
 ["select","id,iscored_handle"],["eq","iscored_handle","DON"]]);
});
test("displaced medal does not query",async()=>{
 const {db,calls}=mock();assert.equal((await resolve({...args,db,scoreId:45})).verified,false);
 assert.equal(calls.length,0);
});
test("ambiguous, missing or changed identity fails closed",async()=>{
 for(const rows of [[],[{id:other,iscored_handle:"DON"}],
 [{id:owner,iscored_handle:"DON"},{id:other,iscored_handle:"DON"}]]){
  const {db}=mock(rows);
  assert.equal((await resolve({...args,db})).verified,false);
 }
});
test("private lookup errors fail closed",async()=>{
 await assert.rejects(resolve({...args,db:mock(null,{message:"denied"}).db}),/lookup failed/);
});
