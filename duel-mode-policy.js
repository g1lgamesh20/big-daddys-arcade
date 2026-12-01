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
