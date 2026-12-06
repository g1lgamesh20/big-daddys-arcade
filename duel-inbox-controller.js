/* CHALLENGE YOUR RIVAL — draft-only verified inbox controller.
 * Requires an authenticated backend adapter; deliberately does not make
 * unauthenticated REST calls or trust an initials string as authorization.
 * No live integration until server RPC/RLS contract is implemented and tested.
 */
import {createDuelPrompt} from "./duel-prompt.js?v=arena-20261206";
import {DUEL_ID,deadlineOf,getSnooze,setSnooze,snoozeUntil,clearSnooze} from "./duel-reminder-core.js?v=completion-deadline-20261205";

const safeDate=v=>typeof v==="string"&&Number.isFinite(Date.parse(v));
export function normalizePendingDuel(row,now=Date.now()){
 if(!row||typeof row!=="object"||typeof row.id!=="string"||
    !row.id||row.status!=="pending"||!safeDate(row.accept_deadline)||
    !safeDate(row.score_deadline)||Date.parse(row.accept_deadline)<=now||
    Date.parse(row.score_deadline)<=now)return null;
 const challenger=String(row.challenger_name||"").trim();
 const game=String(row.game_name||"").trim();
 if(!challenger||!game||challenger.length>80||game.length>160)return null;
 return {id:row.id,challenger,game,deadline:deadlineOf(row),scoreDeadline:row.score_deadline,
  acceptBy:new Date(row.accept_deadline).toLocaleString("en-US",{timeZone:"America/New_York",weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit",timeZoneName:"short"}),
  submitBy:new Date(row.score_deadline).toLocaleString("en-US",{timeZone:"America/New_York",weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit",timeZoneName:"short"})};
}
export function createVerifiedDuelInbox({
 backend, mount=document.body, soundEnabled=()=>true,
 clock=()=>Date.now(), documentRef=document, windowRef=window, canRefresh=()=>true
}={}){
 if(typeof backend?.listMine!=="function"||typeof backend?.respond!=="function"||
    typeof backend?.isVerified!=="function")
  throw new TypeError("Authenticated Duel backend adapter required");
 let destroyed=false,active=false,generation=0,pending=[],visibleId=null;
 let requested=new URLSearchParams(windowRef.location?.search||"").get("challenge");if(!DUEL_ID.test(requested))requested=null;
 const popup=createDuelPrompt({mount,soundEnabled,onLater:(id)=>{const row=pending.find(x=>x.id===id);if(row)setSnooze(id,snoozeUntil(row.deadline,clock()));visibleId=null;queueMicrotask(showNext);},onResolved:()=>{visibleId=null;showNext();},onDecision:async ({challengeId,action})=>{
  if(destroyed||!active||!backend.isVerified())return {ok:false};
  // Backend must authorize verified actor, challenge ownership and deadline.
  const result=await backend.respond({challengeId,action});
  if(result?.ok===true){pending=pending.filter(x=>x.id!==challengeId);clearSnooze(challengeId);}
  return result;
 }});
 function showNext(){
  if(destroyed||!active||!backend.isVerified()||!canRefresh())return;
  pending=pending.filter(x=>x.deadline>clock());
  const target=requested&&pending.find(x=>x.id===requested);const next=target||pending.find(x=>getSnooze(x.id)<=clock());
  if(target){clearSnooze(target.id);requested=null;}
  if(visibleId&&!pending.some(x=>x.id===visibleId)){popup.close();visibleId=null;}
  if(next&&next.id!==visibleId){visibleId=next.id;popup.show({...next,opponent:backend.getVerifiedHandle?.()});}
 }
 async function refresh({newOpening=false}={}){
  if(destroyed||!canRefresh())return;
  const ticket=++generation;
  if(newOpening){visibleId=null;popup.close();}
  if(!backend.isVerified()){active=false;popup.close();pending=[];return;}
  active=true;
  try{
   const rows=await backend.listMine();
   if(ticket!==generation||destroyed||!backend.isVerified()||!canRefresh())return;
   pending=Array.isArray(rows)?rows.map(x=>normalizePendingDuel(x,clock())).filter(Boolean):[];
   if(visibleId&&!pending.some(x=>x.id===visibleId)){popup.close();visibleId=null;}
   // Avoid reopening a dismissed prompt on background refresh.
   showNext();
  }catch{
   if(ticket===generation&&canRefresh()){active=false;popup.close();pending=[];}
  }
 }
 function deactivate(){++generation;active=false;pending=[];visibleId=null;popup.close();}
 function onVerified(){void refresh({newOpening:true});}
 function onVerificationStart(){deactivate();}
 // Tab focus and bfcache restore are NOT a new app session. Preserve
 // Remind Me Later dismissals until a real Player Pass activation or reload.
 function onForeground(){if(!documentRef.hidden)void refresh();}
 windowRef.addEventListener("arcade-player-pass-activated",onVerified);
 windowRef.addEventListener("arcade-player-pass-verification-started",onVerificationStart);
 windowRef.addEventListener("pageshow",onForeground);
 documentRef.addEventListener("visibilitychange",onForeground);
 // A future server-authenticated integration can call refresh() after
 // receiving a deep link or a real challenge update.
 const timer=setInterval(()=>{if(!documentRef.hidden)showNext();},1000);
 return {refresh,deactivate,destroy(){
  clearInterval(timer);
  destroyed=true;deactivate();
  windowRef.removeEventListener("arcade-player-pass-activated",onVerified);
  windowRef.removeEventListener("arcade-player-pass-verification-started",onVerificationStart);
  windowRef.removeEventListener("pageshow",onForeground);
  documentRef.removeEventListener("visibilitychange",onForeground);
  popup.destroy();
 }};
}
