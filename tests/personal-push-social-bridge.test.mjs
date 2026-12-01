import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const root=new URL("../",import.meta.url);
const load=async file=>await readFile(new URL(file,root),"utf8");
const policy="data:text/javascript,"+encodeURIComponent(await load("personal-push-event-policy.js"));
const events="data:text/javascript,"+encodeURIComponent(
  (await load("personal-push-verified-events.js")).replace(
    '"./personal-push-event-policy.js"',JSON.stringify(policy)));
const medal="data:text/javascript,"+encodeURIComponent(await load("personal-push-current-medals.js"));
const bridge="data:text/javascript,"+encodeURIComponent(
  (await load("personal-push-social-bridge.js"))
    .replace('"./personal-push-current-medals.js"',JSON.stringify(medal))
    .replace('"./personal-push-verified-events.js"',JSON.stringify(events)));
const {prepareTrustedMedalSocialBatch}=await import(bridge);
const currentScores={scores:[{id:123,name:"DON",game:1,gameName:"Test Game",score:1000,date:"2026-12-01"}]};
const cutoff="2026-12-01T00:00:00Z";
const comment={id:5,score_id:123,player_initials:"POD",
  created_at:"2026-12-01T01:00:00Z",is_hidden:false};
test("trusted medal social comment maps to DON only",()=>{
  const out=prepareTrustedMedalSocialBatch({currentScores,comments:[comment],cutoff,trustedSource:true});
  assert.equal(out.length,1);
  assert.equal(out[0].recipient_handle,"DON");
  assert.equal(out[0].event_key,"medal-trash-talk:comment:5");
});
test("missing score, hidden comment, self comment and old events fail closed",()=>{
  const comments=[{...comment,score_id:999},{...comment,is_hidden:true},
    {...comment,player_initials:"DON"},
    {...comment,created_at:"2026-11-30T23:59:59Z"}];
  assert.deepEqual(prepareTrustedMedalSocialBatch({currentScores,comments,cutoff,trustedSource:true}),[]);
});
test("untrusted snapshot fails closed and duplicate source rows collapse",()=>{
  assert.equal(prepareTrustedMedalSocialBatch({currentScores,comments:[comment],cutoff}).length,0);
  assert.equal(prepareTrustedMedalSocialBatch({currentScores,comments:[comment,comment],cutoff,trustedSource:true}).length,1);
});
test("reaction add creates delayed props, remove does not",()=>{
  const reactions=[{id:7,score_id:123,player_initials:"POD",event_action:"add",
    new_reaction:"heart",occurred_at:"2026-12-01T01:00:00Z"},
    {id:8,score_id:123,player_initials:"POD",event_action:"remove",
    new_reaction:null,occurred_at:"2026-12-01T01:01:00Z"}];
  const out=prepareTrustedMedalSocialBatch({currentScores,reactions,cutoff,trustedSource:true});
  assert.equal(out.length,1);
  assert.equal(out[0].kind,"medal_props");
  assert.equal(out[0].due_at,"2026-12-01T03:00:00.000Z");
});
