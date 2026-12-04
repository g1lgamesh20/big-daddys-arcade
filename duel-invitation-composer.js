/* CHALLENGE YOUR RIVAL!!! — invitation composer (draft-only).
 * Requires a trusted backend that returns server-authorized opponents and
 * eligible iScored games. Does not load in production and never sends pushes.
 * Server MUST independently validate actor, opponent, game, oath and schedule.
 */
import {DUEL_OATH} from "./duel-mode-policy.js";

const isUuid=v=>typeof v==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const cleanLabel=v=>typeof v==="string"&&v.trim().length>0&&v.length<=160;
export function validateInvitationSelection({opponentId,gameId,oathAccepted,opponents,games}={}){
 if(!isUuid(opponentId)||!Array.isArray(opponents)||
    !opponents.some(p=>p.id===opponentId&&p.eligible===true))
  return {ok:false,reason:"Choose an eligible rival."};
 if(!Number.isSafeInteger(gameId)||gameId<=0||!Array.isArray(games)||
    !games.some(g=>g.id===gameId&&g.eligible===true))
  return {ok:false,reason:"Choose an eligible arcade game."};
 if(oathAccepted!==true)return {ok:false,reason:"Swear the Arcade Honor oath first."};
 return {ok:true};
}

export function createDuelInvitationComposer({mount,backend,documentRef=document}={}){
 if(!mount?.append||!backend||typeof backend.isVerified!=="function"||
    typeof backend.listEligibleOpponents!=="function"||
    typeof backend.listEligibleGames!=="function"||
    typeof backend.createInvitation!=="function")
  throw new TypeError("Verified Duel invitation backend required");
 const root=documentRef.createElement("section");
 root.className="duel-invite-composer";
 root.setAttribute("aria-label","Challenge Your Rival");
 root.innerHTML=`<h2>⚔️ CHALLENGE YOUR RIVAL!!!</h2>
 <p>ONE GAME. ONE CREDIT. ONE CHANCE.</p>
 <form><p data-duel-roster-note>Only players with an active Player Pass can be challenged.</p><label>YOUR RIVAL <select name="opponent" required><option value="">SELECT A RIVAL</option></select></label>
 <label>THE BATTLEGROUND <select name="game" required><option value="">SELECT A GAME</option></select></label>
 <label><input name="oath" type="checkbox" required> <span data-duel-oath></span></label>
 <button type="submit" disabled>⚔️ ISSUE CHALLENGE</button>
 <p role="status" aria-live="polite" data-duel-status></p></form>`;
 root.querySelector("[data-duel-oath]").textContent=DUEL_OATH;
 mount.append(root);
 const form=root.querySelector("form"),opponent=form.elements.namedItem("opponent"),
  game=form.elements.namedItem("game"),oath=form.elements.namedItem("oath"),
  submit=form.querySelector('button[type="submit"]'),status=root.querySelector("[data-duel-status]");
 let opponents=[],games=[],generation=0,destroyed=false,busy=false;
 let requestKey=null,requestFingerprint=null;
 function message(text){status.textContent=text;}
 function fill(select,items){
  select.length=1;
  for(const item of items){
   const option=documentRef.createElement("option");
   option.value=String(item.id);option.textContent=item.name;
   select.append(option);
  }
 }
 function fillRivals(items){
  opponent.length=1;
  const ordered=[...items].sort((a,b)=>Number(b.eligible===true)-Number(a.eligible===true)||a.name.localeCompare(b.name));
  for(const item of ordered){
   const option=documentRef.createElement("option");
   option.value=item.eligible===true?item.id:"";
   option.disabled=item.eligible!==true;
   option.textContent=item.eligible===true?"⚔️ "+item.name+" — READY TO CHALLENGE":
    "🔒 "+item.name+(item.self===true?" — YOU":" — PLAYER PASS REQUIRED");
   opponent.append(option);
  }
 }
 function selected(){
  return {opponentId:opponent.value,gameId:Number(game.value),
   oathAccepted:oath.checked,opponents,games};
 }
 function update(){
  const result=validateInvitationSelection(selected());
  submit.disabled=destroyed||busy||!backend.isVerified()||!result.ok;
 }
 async function refresh(){
  const ticket=++generation;
  if(destroyed||!backend.isVerified()){message("Verified Player Pass required.");return;}
  message("Loading eligible rivals and games…");
  try{
   const [rivals,availableGames]=await Promise.all([
    backend.listEligibleOpponents(),backend.listEligibleGames()
   ]);
   if(destroyed||ticket!==generation||!backend.isVerified())return;
   if(!Array.isArray(rivals)||!Array.isArray(availableGames))throw new Error("Invalid catalog");
   opponents=rivals.filter(p=>cleanLabel(p?.name)&&(p.eligible===true?isUuid(p.id):true));
   games=availableGames.filter(g=>Number.isSafeInteger(g?.id)&&g.id>0&&g.eligible===true&&cleanLabel(g.name));
   const previousOpponent=opponent.value,previousGame=game.value;
   // Replacing <option> elements during background polling resets an open
   // native select's scroll position on mobile. Only rebuild changed lists.
   const sameOptions=(select,expected)=>select.options.length===expected.length+1&&
    expected.every((item,i)=>select.options[i+1].value===String(item.id)&&
      select.options[i+1].textContent===item.name);
   const sameRivals=opponent.options.length===opponents.length+1&&opponents.every((item,i)=>{
    const option=opponent.options[i+1];
    return option.value===(item.eligible===true?item.id:"")&&
      option.disabled===(item.eligible!==true)&&
      option.textContent===(item.eligible===true?"⚔️ "+item.name+" — READY TO CHALLENGE":
       "🔒 "+item.name+(item.self===true?" — YOU":" — PLAYER PASS REQUIRED"));
   });
   if(!sameRivals)fillRivals(opponents);
   if(!sameOptions(game,games))fill(game,games);
   if(opponents.some(p=>p.id===previousOpponent&&p.eligible===true))opponent.value=previousOpponent;
   if(games.some(g=>String(g.id)===previousGame&&g.eligible===true))game.value=previousGame;
   message("Choose your rival, game, and swear the oath.");
   update();
  }catch{
   if(ticket===generation&&!destroyed)message("Unable to load verified Duel choices.");
  }
 }
 async function onSubmit(event){
  event.preventDefault();
  if(destroyed||busy||!backend.isVerified())return;
  const values=selected(),validation=validateInvitationSelection(values);
  if(!validation.ok){message(validation.reason);update();return;}
  const fingerprint=values.opponentId+":"+values.gameId;
  if(requestFingerprint!==fingerprint){requestKey=null;requestFingerprint=fingerprint;}
  if(!requestKey){
   if(!globalThis.crypto?.randomUUID){message("Secure challenge creation is unavailable on this device.");return;}
   requestKey=globalThis.crypto.randomUUID();
  }
  busy=true;update();message("Issuing challenge…");
  try{
   // Only IDs and oath are sent. Server computes authoritative dates, actor,
   // verified eligibility, rate limits, and idempotency.
   const result=await backend.createInvitation({
    opponentId:values.opponentId,gameId:values.gameId,oathAccepted:true,requestKey
   });
   if(destroyed)return;
   if(result?.ok!==true)throw new Error("Server refused invitation");
   requestKey=null;requestFingerprint=null;
   oath.checked=false;opponent.value="";game.value="";
   message("⚔️ CHALLENGE ISSUED! "+(result.push==="provider-accepted"?"Private push accepted by OneSignal.":result.push==="no-linked-subscription"?"Rival has no linked push subscription; ask them to check Duel Mode.":"Ask your rival to check Duel Mode for the invitation."));
  }catch{
   if(!destroyed)message("Challenge not confirmed. Please check before trying again.");
  }finally{busy=false;if(!destroyed)update();}
 }
 form.addEventListener("change",update);
 form.addEventListener("submit",onSubmit);
 return {element:root,refresh,deactivate(){++generation;requestKey=null;requestFingerprint=null;opponents=[];games=[];fill(opponent,[]);fill(game,[]);submit.disabled=true;message("Verified Player Pass required.");},
 destroy(){destroyed=true;++generation;root.remove();}};
}
