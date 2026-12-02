import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const pref=await readFile(new URL("../personal-push-preference-resolver.js",import.meta.url),"utf8");
const prefUrl="data:text/javascript,"+encodeURIComponent(pref);
const code=(await readFile(new URL("../personal-push-props-recipient.js",import.meta.url),"utf8"))
 .replace('"./personal-push-preference-resolver.js"',JSON.stringify(prefUrl));
const {resolvePropsDigestRecipient:resolve}=await import("data:text/javascript,"+encodeURIComponent(code));
const digest={digest_id:12,recipient_player_id:"11111111-1111-4111-8111-111111111111",props_count:3};
const id="22222222-2222-4222-8222-222222222222";
function mock(options={}){
 const {targets=[{subscription_id:id}],error=null}=options;
 const preference=Object.hasOwn(options,"preference")?options.preference:true;
 const calls=[];const db={rpc:async(name,args)=>{
  calls.push([name,args]);
  return name==="arcade_personal_push_preference"
   ?{data:preference,error}:{data:targets,error};
 }};
 return {db,calls};
}
test("off by default never queries",async()=>{
 const m=mock();assert.equal((await resolve({db:m.db,digest})).eligible,false);
 assert.equal(m.calls.length,0);
});
test("valid recipient resolves preference then active targets",async()=>{
 const m=mock({targets:[{subscription_id:id},{subscription_id:id}]});
 const r=await resolve({db:m.db,digest,enabled:true});
 assert.equal(r.eligible,true);assert.deepEqual(r.targets,[id]);
 assert.deepEqual(m.calls.map(x=>x[0]),["arcade_personal_push_preference","arcade_personal_push_targets"]);
});
test("unknown or disabled preference blocks targets query",async()=>{
 for(const preference of [null,false,undefined,"true"]){
  const m=mock({preference});const r=await resolve({db:m.db,digest,enabled:true});
  assert.equal(r.eligible,false);assert.equal(m.calls.length,1);
 }
});
test("empty or malformed targets fail closed",async()=>{
 for(const targets of [[],null,[{subscription_id:"bad"}]]){
  assert.equal((await resolve({db:mock({targets}).db,digest,enabled:true})).eligible,false);
 }
});
test("RPC errors and invalid digest fail closed",async()=>{
 assert.equal((await resolve({db:mock({error:{message:"denied"}}).db,digest,enabled:true})).eligible,false);
 const m=mock();assert.equal((await resolve({db:m.db,digest:{...digest,props_count:0},enabled:true})).eligible,false);
 assert.equal(m.calls.length,0);
});
