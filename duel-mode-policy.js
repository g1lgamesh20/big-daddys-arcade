/* REVIEW ONLY — Duel Mode Phase 1.
 * Pure authenticated challenge decision policy. No DB writes, pushes, badges or audio.
 * Authorization is established by the server's verified Player Pass UUID, never
 * by a name or player ID supplied from the browser.
 */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const id=v=>typeof v==="string"&&UUID.test(v);
const date=v=>typeof v==="string"&&Number.isFinite(Date.parse(v));
export const DUEL_TITLE="CHALLENGE YOUR RIVAL!!!";
export const DUEL_OATH="I SWEAR ON MY ARCADE HONOR! I will play one attempt, submit that score, and accept the result. No retries!";
export const DUEL_REACTIONS=Object.freeze({
 accepted:{icon:"🛡️",effect:"steel-clash",message:"THE DUEL IS ON!"},
 declined:{icon:"🐔",effect:"chicken-cluck",message:"YOU TALKED THE TALK… THEN BAWKED THE BAWK!"},
 no_show:{icon:"👻",effect:null,message:"LAST SEEN TALKING TRASH."},
 victory:{icon:"⚔️",effect:null,message:"CHALLENGE ACCEPTED. RIVAL DEFEATED."}
});
// The Duel deadline is midnight Eastern at the END of target Thursday.
// Challenges issued on Thursday target the FOLLOWING Thursday; challenges
// issued Friday-Wednesday target the next upcoming Thursday.
// Thursday 23:59:59.999 ET is valid; Friday 00:00 ET is not.
export function duelSchedule(issuedAt) {
 if(!date(issuedAt)||!/(Z|[+-]\d{2}:\d{2})$/.test(issuedAt))
  return {ok:false,reason:"invalid-issued-at"};
 const d=new Date(issuedAt);
 const parts=Object.fromEntries(new Intl.DateTimeFormat("en-US",{
  timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit",
  weekday:"short",hourCycle:"h23"
 }).formatToParts(d).filter(p=>p.type!=="literal").map(p=>[p.type,p.value]));
 const day=new Date(parts.year+"-"+parts.month+"-"+parts.day+"T12:00:00Z");
 const weekday=day.getUTCDay();
 const daysUntilThursday=(4-weekday+7)%7 || 7;
 day.setUTCDate(day.getUTCDate()+daysUntilThursday);
 const targetThursday=day.toISOString().slice(0,10);
 day.setUTCDate(day.getUTCDate()+1);
 const friday=day.toISOString().slice(0,10);
 // US Eastern at Friday midnight: DST is determined from local Friday noon.
 const probe=new Date(friday+"T12:00:00Z");
 const tz=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",
  timeZoneName:"shortOffset"}).formatToParts(probe)
  .find(p=>p.type==="timeZoneName")?.value;
 const match=/^GMT([+-])(\d{1,2})(?::(\d{2}))?$/.exec(tz||"");
 if(!match)return {ok:false,reason:"unsupported-timezone-offset"};
 const offset=(match[1]==="+"?1:-1)*(Number(match[2])*60+Number(match[3]||0));
 const deadline=new Date(Date.parse(friday+"T00:00:00Z")-offset*60000);
 const acceptanceDeadline=new Date(deadline.getTime()-3*60*60*1000);
 return {ok:true,targetThursday,deadlineExclusive:deadline.toISOString(),
  acceptanceDeadlineExclusive:acceptanceDeadline.toISOString(),
  resultAnnouncementLocal:null,resultAnnouncementRule:"on-both-approved",
  cutoffReviewLocal:friday+" 00:00 America/New_York"};
}
export function duelScoreOnTime({submittedAt,deadlineExclusive}={}){
 return date(submittedAt)&&date(deadlineExclusive)&&
  Date.parse(submittedAt)<Date.parse(deadlineExclusive);
}
export function validateDuelProposal({
 challengerId,opponentId,gameId,gameExists=false,
 targetThursday,createdAt,oathAccepted=false
}={}){
 const reject=reason=>({ok:false,reason});
 if(!id(challengerId)||!id(opponentId)||challengerId===opponentId)
  return reject("invalid-players");
 if(!Number.isSafeInteger(gameId)||gameId<=0||gameExists!==true)
  return reject("invalid-or-unavailable-game");
 if(!date(createdAt)||!/^\d{4}-\d{2}-\d{2}$/.test(targetThursday||""))
  return reject("invalid-schedule");
 const schedule=duelSchedule(createdAt);
 if(!schedule.ok||schedule.targetThursday!==targetThursday)return reject("incorrect-deadline");
 const day=new Date(targetThursday+"T12:00:00Z");
 if(!Number.isFinite(day.getTime())||day.toISOString().slice(0,10)!==targetThursday||
    day.getUTCDay()!==4)return reject("not-a-thursday");
 if(oathAccepted!==true)return reject("honor-oath-required");
 return {ok:true,reason:"proposal-valid"};
}
export function decideDuelResponse({
 challenge,actorPlayerId,decision,now
}={}){
 const reject=reason=>({allowed:false,reason,reaction:null});
 if(!id(actorPlayerId)||!challenge||!id(challenge.opponent_player_id))
  return reject("unauthenticated-or-invalid");
 if(actorPlayerId!==challenge.opponent_player_id)
  return reject("not-challenged-player");
 if(challenge.status!=="pending")return reject("challenge-not-pending");
 if(decision!=="accept"&&decision!=="decline")
  return reject("invalid-decision");
 if(!date(now)||!date(challenge.response_deadline))
  return reject("invalid-response-window");
 if(Date.parse(now)>=Date.parse(challenge.response_deadline))
  return reject("response-window-ended");
 return {allowed:true,reason:"authorized",nextStatus:decision==="accept"?"accepted":"declined",
  reaction:DUEL_REACTIONS[decision==="accept"?"accepted":"declined"]};
}
