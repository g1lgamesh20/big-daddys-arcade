import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const paths=["personal-push-current-medals.js","personal-push-comment-moderation.js","personal-push-medal-recipient.js","personal-push-social-send-check.js","personal-push-medal-comment-verifier.js"];
const urls={};
for(const path of paths){
 let src=await readFile(new URL("../"+path,import.meta.url),"utf8");
 for(const [file,url] of Object.entries(urls))src=src.replaceAll('"./'+file+'"',JSON.stringify(url));
 urls[path]="data:text/javascript,"+encodeURIComponent(src);
}
const {verifyReservedMedalComment:verify}=await import(urls["personal-push-medal-comment-verifier.js"]);
const {buildCurrentMedalIndex}=await import(urls["personal-push-current-medals.js"]);
const owner="11111111-1111-4111-8111-111111111111";
const medalIndex=buildCurrentMedalIndex({scores:[
 {id:42,name:"DON",game:1,gameName:"Galaga",score:1000},
 {id:43,name:"VJG",game:1,gameName:"Galaga",score:900},
 {id:44,name:"AAA",game:1,gameName:"Galaga",score:800},
 {id:45,name:"BBB",game:1,gameName:"Galaga",score:700}
]},{trustedSource:true});
const event={kind:"medal_trash_talk",status:"reserved",score_id:42,
 recipient_player_id:owner,event_key:"medal-trash-talk:comment:17"};
function db({comment={id:17,score_id:42,player_initials:"VJG",is_hidden:false},
 rows=[{player_id:owner,iscored_handle:"DON"}],error=null}={}){
 const calls=[];
 return {calls,from:table=>{calls.push(table);return {
   select:()=>({eq:()=>({maybeSingle:async()=>({data:comment,error})})})
 }},rpc:async(name,args)=>{calls.push(name);return {data:rows,error}}};
}
const base={event,medalIndex,sourceVerified:true,enabled:true};
test("disabled and unverified snapshots never query",async()=>{
 const d=db();assert.equal((await verify({...base,db:d,enabled:false})).send,false);
 assert.equal((await verify({...base,db:d,sourceVerified:false})).send,false);
 assert.equal(d.calls.length,0);
});
test("visible comment to current medal holder is eligible",async()=>{
 const d=db();assert.deepEqual(await verify({...base,db:d}),{send:true,reason:"eligible"});
 assert.deepEqual(d.calls,["arcade_comments","arcade_personal_push_medal_owner"]);
});
test("hidden or missing comments are suppressed",async()=>{
 for(const comment of [null,{id:17,score_id:42,player_initials:"VJG",is_hidden:true}]){
  const d=db({comment});assert.equal((await verify({...base,db:d})).send,false);
  assert.deepEqual(d.calls,["arcade_comments"]);
 }
});
test("displaced medal or changed recipient is suppressed",async()=>{
 assert.equal((await verify({...base,db:db(),event:{...event,score_id:45}})).send,false);
 assert.equal((await verify({...base,db:db({rows:[]})})).send,false);
});
test("self-comment and mismatched score are suppressed",async()=>{
 for(const comment of [
 {id:17,score_id:42,player_initials:"DON",is_hidden:false},
 {id:17,score_id:43,player_initials:"VJG",is_hidden:false}
 ])assert.equal((await verify({...base,db:db({comment})})).send,false);
});
test("invalid key and database failures never send",async()=>{
 const d=db();assert.equal((await verify({...base,db:d,event:{...event,event_key:"bad"}})).send,false);
 assert.equal(d.calls.length,0);
 assert.equal((await verify({...base,db:db({error:{message:"denied"}})})).send,false);
});
