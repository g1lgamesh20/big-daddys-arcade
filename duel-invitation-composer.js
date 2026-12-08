/* CHALLENGE YOUR RIVAL!!! — invitation composer (draft-only).
 * Requires a trusted backend that returns server-authorized opponents and
 * eligible iScored games. Does not load in production and never sends pushes.
 * Server MUST independently validate actor, opponent, game, oath and schedule.
 */
import {makeDuelArena} from "./duel-arena.js?v=slogans-20261208";
import {playDuelSound} from "./duel-sounds.js?v=arena-20261206";
import {DUEL_OATH} from "./duel-mode-policy.js";

const isUuid=v=>typeof v==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const cleanLabel=v=>typeof v==="string"&&v.trim().length>0&&v.length<=160;
// Random selection uses only the same verified eligible roster as the manual picker.
export function randomEligibleRival(opponents,random=Math.random){
 const ids=[...new Set((Array.isArray(opponents)?opponents:[])
  .filter(p=>p?.eligible===true&&p.self!==true&&isUuid(p.id)).map(p=>p.id))];
 if(!ids.length)return null;
 return ids[Math.floor(random()*ids.length)]??null;
}
const RANDOM_RIVAL="__random_rival__";
const thumbnailHandle=name=>/^[A-Z0-9_-]{1,24}$/.test(name);
export function characterRoster(items){
 const seen=new Set();
 const roster=(Array.isArray(items)?items:[]).filter(p=>{
  if(p?.eligible!==true||p.self===true||!isUuid(p.id)||!cleanLabel(p.name)||seen.has(p.id))return false;
  seen.add(p.id);return true;
 }).sort((a,b)=>a.name.localeCompare(b.name));
 if(roster.length)roster.splice(Math.floor(roster.length/2),0,{id:RANDOM_RIVAL,name:"RANDOM"});
 return roster;
}
export function validateInvitationSelection({opponentId,gameId,oathAccepted,opponents,games}={}){
 if(!isUuid(opponentId)||!Array.isArray(opponents)||
    !opponents.some(p=>p.id===opponentId&&p.eligible===true&&p.self!==true))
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
 root.innerHTML=`<h2>⚔️ ISSUE A CHALLENGE</h2>
 <form><div data-duel-arena></div><p data-duel-roster-note>Only players with an active Player Pass can be challenged.</p><select name="opponent" aria-label="Select your rival" hidden><option value="">SELECT A RIVAL</option></select>
 <select name="game" aria-label="Select a game" required><option value="">SELECT A GAME</option></select>
 <label><input name="oath" type="checkbox" required> <span data-duel-oath></span></label>
 <button type="button" data-duel-reload>↻ REFRESH RIVALS &amp; GAMES</button>
 <button type="submit" disabled>⚔️ ISSUE CHALLENGE</button>
 <p role="status" aria-live="polite" data-duel-status></p></form>
 <dialog class="duel-character-dialog" aria-label="Select your rival"><div class="duel-character-header"><h2>CHOOSE YOUR RIVAL</h2><button type="button" data-character-close aria-label="Close character select">✕</button></div><p class="duel-character-note">Select a fighter or let fate decide.</p><div class="duel-character-grid"></div><p data-character-empty role="status"></p></dialog>`;
 root.querySelector("[data-duel-oath]").textContent=DUEL_OATH;
 mount.append(root);
 const arena=makeDuelArena(documentRef);root.querySelector("[data-duel-arena]").append(arena.element);
 const form=root.querySelector("form"),opponent=form.elements.namedItem("opponent"),
  game=form.elements.namedItem("game"),oath=form.elements.namedItem("oath"),
  submit=form.querySelector('button[type="submit"]'),status=root.querySelector("[data-duel-status]");
 // Keep the native game selector stable; the rival portrait opens the roster dialog.
 arena.opponentSlot.classList.add("duel-picker-slot");
 arena.gameSlot.classList.add("duel-picker-slot");
 const rivalButton=documentRef.createElement("button");
 rivalButton.type="button";rivalButton.className="duel-arena-native-picker duel-character-trigger";rivalButton.setAttribute("aria-label","Choose your rival");rivalButton.setAttribute("aria-haspopup","dialog");
 const dialog=root.querySelector(".duel-character-dialog"),grid=dialog.querySelector(".duel-character-grid"),empty=dialog.querySelector("[data-character-empty]");
 const closeButton=dialog.querySelector("[data-character-close]");
 game.classList.add("duel-arena-native-picker");
 const rivalHint=documentRef.createElement("span");rivalHint.className="duel-picker-hint";rivalHint.setAttribute("aria-hidden","true");
 const gameHint=documentRef.createElement("span");gameHint.className="duel-game-picker-hint";gameHint.setAttribute("aria-hidden","true");
 arena.opponentSlot.append(rivalHint,rivalButton);arena.gameSlot.append(gameHint,game);
 let opponents=[],games=[],generation=0,destroyed=false,busy=false,loaded=false,loading=false;
 let requestKey=null,requestFingerprint=null;
 update();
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
  const randomOption=documentRef.createElement("option");
  randomOption.value=RANDOM_RIVAL;randomOption.textContent="🎲 RANDOM RIVAL — SURPRISE ME!";
  randomOption.disabled=!randomEligibleRival(items,()=>0);
  opponent.append(randomOption);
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
 function closeRoster(){if(dialog.open)dialog.close();}
 function renderRoster(){
  grid.replaceChildren();
  const roster=characterRoster(opponents);
  // Balance the rows around a centered mystery fighter, regardless of roster size.
  const middle=roster.findIndex(p=>p.id===RANDOM_RIVAL);
  const flank=Math.min(1,middle,roster.length-middle-1);
  const rows=middle<0?[]:[roster.slice(0,middle-flank),roster.slice(middle-flank,middle+flank+1),roster.slice(middle+flank+1)];
  for(const group of rows){
   if(!group.length)continue;
   const row=documentRef.createElement("div");row.className="duel-character-row";grid.append(row);
   for(const p of group){
   const tile=documentRef.createElement("button");tile.type="button";tile.className="duel-character-tile";
   tile.setAttribute("aria-label",p.id===RANDOM_RIVAL?"Random rival":p.name);
   tile.setAttribute("aria-pressed",String(p.id===opponent.value));
   const face=documentRef.createElement("span");face.className="duel-character-face";
   const name=documentRef.createElement("span");name.className="duel-character-name";name.textContent=p.name;
   const silhouette=documentRef.createElement("span");silhouette.className="duel-character-silhouette";silhouette.setAttribute("aria-hidden","true");face.append(silhouette);
   if(p.id===RANDOM_RIVAL){tile.classList.add("duel-character-random");silhouette.textContent="?";}
   else if(thumbnailHandle(p.name.trim().toUpperCase())){
    const img=documentRef.createElement("img");img.alt="";img.width=128;img.height=128;img.decoding="async";img.loading="lazy";
    img.addEventListener("load",()=>{silhouette.hidden=true;});img.addEventListener("error",()=>{img.hidden=true;silhouette.hidden=false;});
    img.src="./player-portraits/thumbs/"+p.name.trim().toUpperCase()+".webp";face.append(img);
   }
   tile.append(face,name);row.append(tile);
   tile.addEventListener("click",()=>{
    if(destroyed||busy||loading||!backend.isVerified())return;
    const id=p.id===RANDOM_RIVAL?randomEligibleRival(opponents):p.id;
    if(!opponents.some(r=>r.id===id&&r.eligible===true&&r.self!==true))return;
    opponent.value=id;
    if(p.id===RANDOM_RIVAL)message("🎲 RANDOM RIVAL: "+opponents.find(r=>r.id===id).name+"! Choose a game and swear the oath.");
    update();closeRoster();
   });
  }
  }
  empty.textContent=roster.length?"":"No eligible rivals available. Activate Player Pass or refresh the roster.";
 }
 rivalButton.addEventListener("click",async()=>{
  if(destroyed||busy||loading||!backend.isVerified()||dialog.open)return;
  // Requery on each opening so newly activated Player Passes appear without an app reload.
  dialog.showModal();grid.replaceChildren();empty.textContent="Loading eligible fighters…";
  const refreshed=await refresh({force:true});
  if(dialog.open&&!destroyed&&backend.isVerified()){
   if(refreshed)renderRoster();else empty.textContent="Unable to load eligible fighters. Close and try again.";
  }
 });
 closeButton.addEventListener("click",closeRoster);
 dialog.addEventListener("close",()=>rivalButton.focus());
 function selected(){
  return {opponentId:opponent.value,gameId:Number(game.value),
   oathAccepted:oath.checked,opponents,games};
 }
 function update(){
  const result=validateInvitationSelection(selected());
  submit.disabled=destroyed||busy||loading||!backend.isVerified()||!result.ok;
  rivalButton.disabled=destroyed||busy||loading||!backend.isVerified();
  const rival=opponents.find(p=>p.id===opponent.value&&p.eligible===true);
  const battleground=games.find(g=>String(g.id)===game.value);
  arena.update({challenger:backend.getVerifiedHandle?.(),opponent:rival?.name,game:battleground?.name,gameId:battleground?.id});
  rivalHint.textContent=rival?"CHANGE RIVAL ▾":"SELECT RIVAL ▾";
  gameHint.textContent=battleground?"CHANGE GAME ▾":"TAP TO SELECT ▾";
 }
 async function refresh({force=false}={}){
  if(loading||busy||(!force&&loaded))return;
  const ticket=++generation;
  if(destroyed||!backend.isVerified()){message("Verified Player Pass required.");return;}
  loading=true;
  opponent.disabled=game.disabled=true;
  submit.disabled=true;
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
   fillRivals(opponents);fill(game,games);
   if(opponents.some(p=>p.id===previousOpponent&&p.eligible===true))opponent.value=previousOpponent;
   if(games.some(g=>String(g.id)===previousGame&&g.eligible===true))game.value=previousGame;
   loaded=true;
   message("Choose your rival, game, and swear the oath.");
   update();return true;
  }catch{
   if(ticket===generation&&!destroyed)message("Unable to load verified Duel choices.");
  }finally{if(ticket===generation){loading=false;opponent.disabled=game.disabled=false;update();}}
 }
 async function onSubmit(event){
  event.preventDefault();
  if(destroyed||busy||loading||!backend.isVerified())return;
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
   if(!result.replayed)playDuelSound("accept");
   requestKey=null;requestFingerprint=null;
   oath.checked=false;opponent.value="";game.value="";
   message("⚔️ CHALLENGE ISSUED! "+(result.push==="provider-accepted"?"Private push accepted by OneSignal.":result.push==="no-linked-subscription"?"Rival has no linked push subscription; ask them to check Duel Mode.":"Ask your rival to check Duel Mode for the invitation."));
  }catch{
   if(!destroyed)message("Challenge not confirmed. Please check before trying again.");
  }finally{busy=false;if(!destroyed)update();}
 }
 root.querySelector("[data-duel-reload]").addEventListener("click",()=>void refresh({force:true}));
 form.addEventListener("change",event=>{
  if(event.target===opponent&&opponent.value===RANDOM_RIVAL){
   const id=!destroyed&&!busy&&!loading&&backend.isVerified()?randomEligibleRival(opponents):null;
   opponent.value=id||"";
   const rival=opponents.find(p=>p.id===id);
   message(rival?"🎲 RANDOM RIVAL: "+rival.name+"! Choose a game and swear the oath.":"No eligible rivals available. Refresh rivals and games.");
  }
  update();
 });
 form.addEventListener("submit",onSubmit);
 return {element:root,refresh,deactivate(){closeRoster();++generation;loaded=false;loading=false;opponent.disabled=game.disabled=false;requestKey=null;requestFingerprint=null;opponents=[];games=[];fill(opponent,[]);fill(game,[]);submit.disabled=true;rivalButton.disabled=true;arena.update({});message("Verified Player Pass required.");},
 destroy(){closeRoster();destroyed=true;++generation;root.remove();}};
}

