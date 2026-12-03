import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const source=await readFile(new URL("../duel-mode-policy.js",import.meta.url),"utf8");
const {validateDuelProposal:proposal,decideDuelResponse:respond,DUEL_REACTIONS,DUEL_OATH,duelSchedule,duelScoreOnTime}=
 await import("data:text/javascript,"+encodeURIComponent(source));
const a="11111111-1111-4111-8111-111111111111",b="22222222-2222-4222-8222-222222222222";
const p={challengerId:a,opponentId:b,gameId:42,gameExists:true,
 targetThursday:"2026-12-03",createdAt:"2026-12-01T15:00:00Z",oathAccepted:true};
const c={opponent_player_id:b,status:"pending",response_deadline:"2026-12-03T20:00:00Z"};
test("valid challenge requires selected game, Thursday and oath",()=>{
 assert.equal(proposal(p).ok,true);
 for(const patch of [{opponentId:a},{gameExists:false},{gameId:0},
 {targetThursday:"2026-12-04"},{targetThursday:"2026-02-30"},
 {oathAccepted:false}])assert.equal(proposal({...p,...patch}).ok,false);
 assert.match(DUEL_OATH,/one attempt/);
});
test("only the linked challenged Player Pass can respond",()=>{
 assert.equal(respond({challenge:c,actorPlayerId:a,decision:"accept",now:"2026-12-02T10:00:00Z"}).allowed,false);
 assert.equal(respond({challenge:c,actorPlayerId:b,decision:"accept",now:"2026-12-02T10:00:00Z"}).allowed,true);
});
test("accepted and declined reactions retain shield and chicken",()=>{
 const base={challenge:c,actorPlayerId:b,now:"2026-12-02T10:00:00Z"};
 assert.equal(respond({...base,decision:"accept"}).reaction.icon,"🛡️");
 assert.equal(respond({...base,decision:"accept"}).reaction.effect,"steel-clash");
 assert.equal(respond({...base,decision:"decline"}).reaction.icon,"🐔");
 assert.equal(respond({...base,decision:"decline"}).reaction.effect,"chicken-cluck");
 assert.equal(DUEL_REACTIONS.victory.icon,"⚔️");
 assert.equal(DUEL_REACTIONS.no_show.icon,"👻");
});
test("closed or expired challenge cannot be answered",()=>{
 for(const challenge of [{...c,status:"accepted"},c]){
  const now=challenge.status==="accepted"?"2026-12-02T10:00:00Z":"2026-12-03T20:00:00Z";
  assert.equal(respond({challenge,actorPlayerId:b,decision:"decline",now}).allowed,false);
 }
});
test("invalid decision and missing actor fail closed",()=>{
 assert.equal(respond({challenge:c,actorPlayerId:b,decision:"maybe",now:"2026-12-02T10:00:00Z"}).allowed,false);
 assert.equal(respond({challenge:c,decision:"accept",now:"2026-12-02T10:00:00Z"}).allowed,false);
});

test("Monday-Wednesday due same Thursday, Thursday-Sunday next Thursday",()=>{
 const cases=[
 ["2026-12-07T15:00:00Z","2026-12-10"],
 ["2026-12-09T15:00:00Z","2026-12-10"],
 ["2026-12-10T04:59:59Z","2026-12-10"], // Wed 11:59:59 EST
 ["2026-12-10T05:00:00Z","2026-12-17"], // Thu 00:00 EST
 ["2026-12-11T15:00:00Z","2026-12-17"],
 ["2026-12-13T15:00:00Z","2026-12-17"]
 ];
 for(const [issued,thursday] of cases)assert.equal(duelSchedule(issued).targetThursday,thursday);
});
test("Thursday midnight is exclusive and results Friday at 9 Eastern",()=>{
 const s=duelSchedule("2026-12-07T15:00:00Z");
 assert.equal(s.deadlineExclusive,"2026-12-11T05:00:00.000Z");
 assert.equal(s.resultAnnouncementLocal,"2026-12-11 09:00 America/New_York");
 assert.equal(duelScoreOnTime({submittedAt:"2026-12-11T04:59:59Z",deadlineExclusive:s.deadlineExclusive}),true);
 assert.equal(duelScoreOnTime({submittedAt:s.deadlineExclusive,deadlineExclusive:s.deadlineExclusive}),false);
});
test("DST deadline uses Eastern daylight offset",()=>{
 const s=duelSchedule("2027-03-08T15:00:00Z");
 assert.equal(s.targetThursday,"2027-03-11");
 assert.equal(s.deadlineExclusive,"2027-03-12T04:00:00.000Z");
});
test("proposal refuses caller-invented target Thursday",()=>{
 assert.equal(proposal({...p,targetThursday:"2026-12-10"}).ok,false);
});
