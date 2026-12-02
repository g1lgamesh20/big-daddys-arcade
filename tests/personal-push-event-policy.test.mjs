import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const source = await readFile(new URL("../personal-push-event-policy.js", import.meta.url), "utf8");
const { planPersonalNotification, buildPropsDigest } = await import("data:text/javascript," + encodeURIComponent(source));

test("achievement routes to owner without actor", () => {
  const p = planPersonalNotification({type:"achievement",recipient:"don",sourceId:"award:123",trophy:"Golden Encore"});
  assert.equal(p.recipient,"DON");
  assert.equal(p.timing,"immediate");
  assert.match(p.body,/Golden Encore/);
});
test("self-trash-talk is ignored", () => {
  assert.equal(planPersonalNotification({type:"medal_trash_talk",recipient:"DON",actor:"don",scoreId:10,sourceId:"comment:1"}),null);
});
test("medal event needs trusted score owner and score id", () => {
  assert.equal(planPersonalNotification({type:"medal_props",actor:"POD",scoreId:10,sourceId:"reaction:1"}),null);
  assert.equal(planPersonalNotification({type:"medal_props",recipient:"DON",actor:"POD",scoreId:0,sourceId:"reaction:1"}),null);
});
test("different medal events have unique idempotency keys", () => {
  const base={recipient:"DON",actor:"POD",scoreId:10,sourceId:"123"};
  const trash=planPersonalNotification({...base,type:"medal_trash_talk"});
  const props=planPersonalNotification({...base,type:"medal_props"});
  assert.notEqual(trash.key,props.key);
  assert.equal(props.timing,"two_hour_digest");
});
test("props digest groups per recipient and deduplicates events", () => {
  const make=(recipient,sourceId)=>planPersonalNotification({type:"medal_props",recipient,actor:"POD",scoreId:10,sourceId});
  const digests=buildPropsDigest([make("DON","a"),make("DON","a"),make("DON","b"),make("GIL","c")]);
  assert.equal(digests.find(x=>x.recipient==="DON").count,2);
  assert.equal(digests.find(x=>x.recipient==="GIL").count,1);
});
