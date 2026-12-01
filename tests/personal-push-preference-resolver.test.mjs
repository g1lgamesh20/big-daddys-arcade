import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const code=await readFile(new URL("../personal-push-preference-resolver.js",import.meta.url),"utf8");
const {resolvePersonalPushPreference:resolve}=await import("data:text/javascript,"+encodeURIComponent(code));
const id="00000000-0000-4000-8000-000000000001";
test("default OFF avoids any DB call",async()=>{
 const r=await resolve({db:{rpc(){throw Error("called")}},playerId:id,kind:"medal_props"});
 assert.equal(r.allowed,false);
});
test("only explicit boolean true allows Props",async()=>{
 for(const value of [true,false,null,undefined,"true"]){
  const db={rpc:async()=>({data:value,error:null})};
  const r=await resolve({db,playerId:id,kind:"medal_props",enabled:true});
  assert.equal(r.allowed,value===true);
 }
});
test("invalid identity and unsupported kind fail closed",async()=>{
 const db={rpc:async()=>({data:true,error:null})};
 await assert.rejects(resolve({db,playerId:"DON",kind:"medal_props",enabled:true}),/Invalid/);
 await assert.rejects(resolve({db,playerId:id,kind:"achievement",enabled:true}),/Invalid/);
});
test("database error is not interpreted as consent",async()=>{
 await assert.rejects(resolve({db:{rpc:async()=>({data:null,error:{message:"unavailable"}})},
   playerId:id,kind:"medal_trash_talk",enabled:true}),/failed/);
});
test("SQL lookup is service-role-only and has no implicit defaults",async()=>{
 const sql=await readFile(new URL("../supabase/review-only/personal-push-preferences.sql",import.meta.url),"utf8");
 assert.match(sql,/revoke all on function public\.arcade_personal_push_preference\(uuid,text\)/i);
 assert.match(sql,/grant execute on function public\.arcade_personal_push_preference\(uuid,text\)\s+to service_role/i);
 assert.match(sql,/props_enabled boolean not null/i);
 assert.doesNotMatch(sql,/props_enabled boolean not null default true/i);
});
