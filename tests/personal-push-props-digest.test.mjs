import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const code=await readFile(new URL("../personal-push-props-digest.js",import.meta.url),"utf8");
const {planDuePropsDigests}=await import("data:text/javascript,"+encodeURIComponent(code));
const settings={now:"2026-12-01T15:00:00Z",activationCutoff:"2026-12-01T00:00:00Z"};
const row=(id,recipient="DON",occurred="2026-12-01T12:00:00Z")=>({
 id,recipient_handle:recipient,kind:"medal_props",status:"pending",
 event_key:"medal-props:reaction-event:"+id,occurred_at:occurred,
 due_at:new Date(Date.parse(occurred)+7200000).toISOString()
});
test("one due digest per player, distinct rows counted once",()=>{
 const result=planDuePropsDigests([row(3),row(2),row(2),row(4,"VJG")],settings);
 assert.deepEqual(result.map(x=>[x.recipient_handle,x.count]),[["DON",2],["VJG",1]]);
 assert.deepEqual(result[0].source_ids,[2,3]);
});
test("not-yet-due, pre-activation, sent and wrong-kind events are excluded",()=>{
 const rows=[row(1,"DON","2026-12-01T14:00:00Z"),
 row(2,"DON","2026-11-30T12:00:00Z"),
 {...row(3),status:"sent"},{...row(4),kind:"achievement"},row(5)];
 assert.deepEqual(planDuePropsDigests(rows,settings).map(x=>x.count),[1]);
});
test("conflicting duplicate keys fail closed",()=>{
 assert.throws(()=>planDuePropsDigests([row(1),{...row(2),event_key:row(1).event_key}],settings),/Conflicting/);
});
test("unbounded batches and invalid clocks fail closed",()=>{
 assert.throws(()=>planDuePropsDigests([row(1),row(2)],{...settings,maxRows:1}),/bound/);
 assert.throws(()=>planDuePropsDigests([row(1)],{...settings,now:"invalid"}),/Invalid/);
});
