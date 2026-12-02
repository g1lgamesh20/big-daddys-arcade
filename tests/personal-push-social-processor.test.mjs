import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const load=async p=>readFile(new URL("../"+p,import.meta.url),"utf8");
const url=s=>"data:text/javascript,"+encodeURIComponent(s);
const policy=url(await load("personal-push-event-policy.js"));
const verified=url((await load("personal-push-verified-events.js"))
  .replace('"./personal-push-event-policy.js"',JSON.stringify(policy)));
const medal=url(await load("personal-push-current-medals.js"));
const bridge=url((await load("personal-push-social-bridge.js"))
  .replace('"./personal-push-current-medals.js"',JSON.stringify(medal))
  .replace('"./personal-push-verified-events.js"',JSON.stringify(verified)));
const collector=url(await load("personal-push-social-collector.js"));
const outbox=url(await load("personal-push-outbox-adapter.js"));
const checkpoint=url(await load("personal-push-cursor-checkpoint.js"));
const preflight=url(await load("personal-push-score-source-preflight.js"));
const processor=url((await load("personal-push-social-processor.js"))
  .replace('"./personal-push-score-source-preflight.js"',JSON.stringify(preflight))
  .replace('"./personal-push-current-medals.js"',JSON.stringify(medal))
  .replace('"./personal-push-social-collector.js"',JSON.stringify(collector))
  .replace('"./personal-push-social-bridge.js"',JSON.stringify(bridge))
  .replace('"./personal-push-outbox-adapter.js"',JSON.stringify(outbox))
  .replace('"./personal-push-cursor-checkpoint.js"',JSON.stringify(checkpoint)));
const {processPersonalPushSocialPage}=await import(processor);
const currentScores={scores:[{id:123,name:"DON",game:1,gameName:"Test Game",score:1000,date:"2026-12-01"}]};
const comment={id:10,score_id:123,player_initials:"POD",
  created_at:"2026-12-01T01:00:00Z",is_hidden:false};
const cutoff="2026-12-01T00:00:00Z";
const scoreSource={sourceUrl:"https://www.iscored.info/api/G1LGAMESH/getAllScores",fetchedAt:"2026-12-01T01:02:00Z",now:"2026-12-01T01:03:00Z",approvalSemanticsConfirmed:true};
function mock({comments=[comment],reactions=[],enqueue=true,checkpoint=true}={}) {
  const calls=[];
  const db={
    from:table=>({select:()=>({gt:(_,cursor)=>({
      order:()=>({limit:async n=>({data:(table==="arcade_comments"?comments:reactions)
        .filter(x=>x.id>cursor).slice(0,n),error:null})})
    })})}),
    rpc:async(name,args)=>{
      calls.push({name,args});
      if(name==="arcade_personal_push_enqueue_v2")
        return {data:enqueue?"inserted":"rejected",error:null};
      if(name==="arcade_personal_push_advance_cursor")
        return {data:checkpoint,error:null};
      throw Error("Unexpected RPC");
    }
  };
  return {db,calls};
}
test("off by default, zero database operations",async()=>{
  const result=await processPersonalPushSocialPage({db:{from(){throw Error("touched")}}});
  assert.equal(result.mode,"disabled");
});
test("verified comment enqueued before cursor checkpoint",async()=>{
  const {db,calls}=mock();
  const result=await processPersonalPushSocialPage({db,currentScores,scoreSource,cutoff,
    commentCursor:9,reactionCursor:0,trustedSource:true,authoritativeMedalOwnership:true,enabled:true});
  assert.equal(result.inserted,1);
  assert.deepEqual(result.advanced,["comments"]);
  assert.deepEqual(calls.map(c=>c.name),
    ["arcade_personal_push_enqueue_v2","arcade_personal_push_advance_cursor"]);
  assert.equal(calls[0].args.p_recipient_handle,"DON");
  assert.equal(calls[1].args.p_next_id,10);
});
test("queue rejection holds cursor for operator review",async()=>{
  const {db,calls}=mock({enqueue:false});
  await assert.rejects(processPersonalPushSocialPage({db,currentScores,scoreSource,cutoff,
    commentCursor:9,reactionCursor:0,trustedSource:true,authoritativeMedalOwnership:true,enabled:true}),/rejection/);
  assert.equal(calls.filter(c=>c.name==="arcade_personal_push_advance_cursor").length,0);
});
test("untrusted source fails closed",async()=>{
  const {db,calls}=mock();
  await assert.rejects(processPersonalPushSocialPage({db,currentScores,scoreSource,cutoff,
    commentCursor:9,reactionCursor:0,enabled:true}),/provenance/);
  assert.equal(calls.length,0);
});

test("matching duplicate replay advances cursor without sending twice",async()=>{
  const {db,calls}=mock();
  const original=db.rpc;
  db.rpc=async(name,args)=>name==="arcade_personal_push_enqueue_v2"
    ? (calls.push({name,args}),{data:"duplicate",error:null}) : original(name,args);
  const result=await processPersonalPushSocialPage({db,currentScores,scoreSource,cutoff,
    commentCursor:9,reactionCursor:0,trustedSource:true,authoritativeMedalOwnership:true,enabled:true});
  assert.equal(result.inserted,0);
  assert.deepEqual(result.advanced,["comments"]);
});

test("recent medal alerts alone cannot authorize personal notifications",async()=>{
  const {db,calls}=mock();
  await assert.rejects(processPersonalPushSocialPage({db,currentScores,scoreSource,cutoff,
    commentCursor:9,reactionCursor:0,trustedSource:true,enabled:true}),/Authoritative current medal ownership/);
  assert.equal(calls.length,0);
});

test("stale source blocks all database reads and writes",async()=>{
 const {db,calls}=mock();
 let reads=0;
 const original=db.from;
 db.from=(...args)=>{reads++;return original(...args)};
 await assert.rejects(processPersonalPushSocialPage({db,currentScores,
   scoreSource:{...scoreSource,now:"2026-12-01T02:00:00Z"},cutoff,
   commentCursor:9,reactionCursor:0,trustedSource:true,
   authoritativeMedalOwnership:true,enabled:true}),/stale-or-invalid-fetch/);
 assert.equal(reads,0);assert.equal(calls.length,0);
});
test("unconfirmed approval semantics blocks queue and cursor",async()=>{
 const {db,calls}=mock();let reads=0;
 const original=db.from;db.from=(...args)=>{reads++;return original(...args)};
 await assert.rejects(processPersonalPushSocialPage({db,currentScores,
   scoreSource:{...scoreSource,approvalSemanticsConfirmed:false},cutoff,
   commentCursor:9,reactionCursor:0,trustedSource:true,
   authoritativeMedalOwnership:true,enabled:true}),/approval-semantics-unconfirmed/);
 assert.equal(reads,0);assert.equal(calls.length,0);
});

test("untrusted metadata cannot replace authoritative score payload",async()=>{
 const {db,calls}=mock();let reads=0;
 const original=db.from;db.from=(...args)=>{reads++;return original(...args)};
 await assert.rejects(processPersonalPushSocialPage({db,
   currentScores:{scores:[]},
   scoreSource:{...scoreSource,payload:currentScores},
   cutoff,commentCursor:9,reactionCursor:0,trustedSource:true,
   authoritativeMedalOwnership:true,enabled:true}),/missing-or-empty-scores/);
 assert.equal(reads,0);assert.equal(calls.length,0);
});

test("unresolved medal score holds cursor and does not enqueue",async()=>{
 const {db,calls}=mock({comments:[{...comment,score_id:999}]});
 await assert.rejects(processPersonalPushSocialPage({db,currentScores,scoreSource,cutoff,
   commentCursor:9,reactionCursor:0,trustedSource:true,
   authoritativeMedalOwnership:true,enabled:true}),/stream=comments, event_id=10, score_id=999/);
 assert.equal(calls.length,0);
});
