import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const policy=await readFile(new URL("../personal-push-event-policy.js",import.meta.url),"utf8");
const events=await readFile(new URL("../personal-push-verified-events.js",import.meta.url),"utf8");
const policyUrl="data:text/javascript,"+encodeURIComponent(policy);
const moduleUrl="data:text/javascript,"+encodeURIComponent(events.replace(
  '"./personal-push-event-policy.js"',JSON.stringify(policyUrl)
));
const {prepareVerifiedSocialEvent,prepareVerifiedAchievement}=await import(moduleUrl);
const cutoff="2026-12-01T12:00:00Z";
const score={scoreId:123,ownerHandle:"DON",verified:true,isMedal:true};
const comment={id:44,kind:"comment",score_id:123,player_initials:"POD",
  occurred_at:"2026-12-01T12:01:00Z",is_hidden:false};
test("verified medal comment routes to score owner",()=>{
  const e=prepareVerifiedSocialEvent(comment,score,cutoff);
  assert.equal(e.recipient_handle,"DON");
  assert.equal(e.kind,"medal_trash_talk");
  assert.equal(e.event_key,"medal-trash-talk:comment:44");
});
test("no self notification, stale event, hidden comment or unverified medal",()=>{
  assert.equal(prepareVerifiedSocialEvent({...comment,player_initials:"DON"},score,cutoff),null);
  assert.equal(prepareVerifiedSocialEvent({...comment,occurred_at:"2026-11-30T10:00:00Z"},score,cutoff),null);
  assert.equal(prepareVerifiedSocialEvent({...comment,is_hidden:true},score,cutoff),null);
  assert.equal(prepareVerifiedSocialEvent(comment,{...score,verified:false},cutoff),null);
  assert.equal(prepareVerifiedSocialEvent(comment,{...score,scoreId:999},cutoff),null);
});
test("new Props are delayed two hours; removal ignored",()=>{
  const e=prepareVerifiedSocialEvent({...comment,kind:"reaction",event_action:"add",new_reaction:"heart"},score,cutoff);
  assert.equal(e.kind,"medal_props");
  assert.equal(e.due_at,"2026-12-01T14:01:00.000Z");
  assert.equal(prepareVerifiedSocialEvent({...comment,kind:"reaction",event_action:"remove"},score,cutoff),null);
});
test("achievement requires verified new unlock",()=>{
  const unlock={verified:true,ownerHandle:"DON",awardKey:"score:44:gold",trophyName:"Gold!",
    occurred_at:"2026-12-01T12:01:00Z"};
  assert.equal(prepareVerifiedAchievement(unlock,cutoff).recipient_handle,"DON");
  assert.equal(prepareVerifiedAchievement({...unlock,verified:false},cutoff),null);
  assert.equal(prepareVerifiedAchievement({...unlock,occurred_at:"2026-11-30T12:00:00Z"},cutoff),null);
});
