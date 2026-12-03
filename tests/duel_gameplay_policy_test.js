// Offline Duel gameplay contract tests. No login, database or push credentials.
import { duelSchedule, duelScoreOnTime, validateDuelProposal, decideDuelResponse, DUEL_OATH } from "../duel-mode-policy.js";
const challengerId = "11111111-1111-4111-8111-111111111111";
const opponentId = "22222222-2222-4222-8222-222222222222";
const check = (condition, message) => { if (!condition) throw Error(message); };

Deno.test("Friday challenge targets upcoming Thursday with 9 PM ET response and midnight cutoff", () => {
 const s=duelSchedule("2026-12-04T15:00:00Z");
 check(s.ok && s.targetThursday==="2026-12-10","wrong Thursday");
 check(s.acceptanceDeadlineExclusive==="2026-12-11T02:00:00.000Z","wrong response cutoff");
 check(s.deadlineExclusive==="2026-12-11T05:00:00.000Z","wrong score cutoff");
});
Deno.test("Thursday-issued challenge targets following Thursday", () => {
 const s=duelSchedule("2026-12-03T15:00:00Z");
 check(s.ok && s.targetThursday==="2026-12-10","Thursday rule broken");
});
Deno.test("spring DST uses EDT instead of EST", () => {
 const s=duelSchedule("2027-03-12T16:00:00Z");
 check(s.ok && s.targetThursday==="2027-03-18","spring target incorrect");
 check(s.deadlineExclusive==="2027-03-19T04:00:00.000Z","spring midnight offset wrong");
 check(s.acceptanceDeadlineExclusive==="2027-03-19T01:00:00.000Z","spring 9 PM offset wrong");
});
Deno.test("score must precede exclusive midnight cutoff", () => {
 const deadline=duelSchedule("2026-12-04T15:00:00Z").deadlineExclusive;
 check(duelScoreOnTime({submittedAt:"2026-12-11T04:59:59.999Z",deadlineExclusive:deadline}),"valid score rejected");
 check(!duelScoreOnTime({submittedAt:deadline,deadlineExclusive:deadline}),"midnight score accepted");
});
Deno.test("proposal requires valid verified game, distinct players and honor oath", () => {
 const base={challengerId,opponentId,gameId:42,gameExists:true,targetThursday:"2026-12-10",createdAt:"2026-12-04T15:00:00Z",oathAccepted:true};
 check(validateDuelProposal(base).ok,"valid proposal rejected");
 check(!validateDuelProposal({...base,oathAccepted:false}).ok,"missing oath accepted");
 check(!validateDuelProposal({...base,opponentId:challengerId}).ok,"self challenge accepted");
 check(!validateDuelProposal({...base,gameExists:false}).ok,"unverified game accepted");
 check(!validateDuelProposal({...base,targetThursday:"2026-12-17"}).ok,"incorrect week accepted");
 check(DUEL_OATH.includes("No retries!"),"honor oath changed");
});
Deno.test("only challenged player can respond while pending before deadline", () => {
 const challenge={opponent_player_id:opponentId,status:"pending",response_deadline:"2026-12-11T02:00:00.000Z"};
 const base={challenge,actorPlayerId:opponentId,decision:"accept",now:"2026-12-11T01:59:59.999Z"};
 check(decideDuelResponse(base).allowed,"valid accept rejected");
 check(!decideDuelResponse({...base,actorPlayerId:challengerId}).allowed,"challenger impersonated opponent");
 check(!decideDuelResponse({...base,now:challenge.response_deadline}).allowed,"late acceptance allowed");
 check(!decideDuelResponse({...base,challenge:{...challenge,status:"declined"}}).allowed,"double response allowed");
});
