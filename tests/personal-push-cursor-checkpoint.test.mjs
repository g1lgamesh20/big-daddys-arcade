import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const src=await readFile(new URL("../personal-push-cursor-checkpoint.js",import.meta.url),"utf8");
const {advancePersonalPushCursor}=await import("data:text/javascript,"+encodeURIComponent(src));
test("checkpoint is off by default",async()=>{
  const db={rpc(){throw Error("should not call")}};
  assert.equal((await advancePersonalPushCursor({db,stream:"comments",expectedId:1,nextId:2})).advanced,false);
});
test("CAS checkpoint sends exact expected and next IDs",async()=>{
  let call;
  const db={rpc:async(name,args)=>{call={name,args};return {data:true,error:null}}};
  const out=await advancePersonalPushCursor({db,stream:"reactions",expectedId:7,nextId:9,enabled:true});
  assert.equal(out.advanced,true);
  assert.equal(call.name,"arcade_personal_push_advance_cursor");
  assert.deepEqual(call.args,{p_stream:"reactions",p_expected_id:7,p_next_id:9});
});
test("conflict and RPC failure halt progress",async()=>{
  await assert.rejects(advancePersonalPushCursor({db:{rpc:async()=>({data:false,error:null})},
    stream:"comments",expectedId:1,nextId:2,enabled:true}),/concurrently/);
  await assert.rejects(advancePersonalPushCursor({db:{rpc:async()=>({data:null,error:{code:"42501"}})},
    stream:"comments",expectedId:1,nextId:2,enabled:true}));
});
test("rejects rewinds and invalid stream",async()=>{
  const db={rpc:async()=>({data:true,error:null})};
  await assert.rejects(advancePersonalPushCursor({db,stream:"comments",expectedId:10,nextId:9,enabled:true}));
  await assert.rejects(advancePersonalPushCursor({db,stream:"bad",expectedId:1,nextId:2,enabled:true}));
});
