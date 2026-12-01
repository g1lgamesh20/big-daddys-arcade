import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const code=await readFile(new URL("../personal-push-props-delivery-decision.js",import.meta.url),"utf8");
const {decidePropsDigestDelivery:decide}=await import("data:text/javascript,"+encodeURIComponent(code));
const base={digest:{digest_id:42,recipient_player_id:"00000000-0000-4000-8000-000000000001",props_count:3},
 targets:["11111111-1111-4111-8111-111111111111"],
 preference:true,moderationVerified:true,ownershipVerified:true,enabled:true};
test("disabled by default",()=>assert.equal(decide().send,false));
test("eligible digest deduplicates targets and builds stable identity",()=>{
 const r=decide({...base,targets:[...base.targets,...base.targets]});
 assert.equal(r.send,true);assert.equal(r.targets.length,1);
 assert.match(r.idempotency_key_input,/props-digest:42:/);
 assert.match(r.body,/3 new Props/);
});
test("unknown or opted-out preferences always block",()=>{
 for(const preference of [undefined,null,false,"true"])
   assert.equal(decide({...base,preference}).send,false);
});
test("unverified moderation or ownership always block",()=>{
 assert.equal(decide({...base,moderationVerified:false}).send,false);
 assert.equal(decide({...base,ownershipVerified:false}).send,false);
});
test("missing or invalid active subscriptions block",()=>{
 for(const targets of [null,[],["invalid"],[...base.targets,"bad"]])
   assert.equal(decide({...base,targets}).send,false);
});
test("invalid digest and disabled switch block",()=>{
 assert.equal(decide({...base,enabled:false}).send,false);
 assert.equal(decide({...base,digest:{...base.digest,props_count:0}}).send,false);
});
