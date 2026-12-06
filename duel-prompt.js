import {makeDuelArena} from "./duel-arena.js?v=20261206";
import {remainingText,snoozeUntil,completionDeadlineText} from "./duel-reminder-core.js?v=completion-deadline-20261205";
import {playDuelSound} from "./duel-sounds.js?v=arena-20261206";
/* CHALLENGE YOUR RIVAL!!! — presentation-only module, draft branch.
 * No network calls, state transitions, or authentication decisions occur here.
 * A future authenticated controller must supply server-verified challenge data,
 * handle action requests, and revalidate authorization on the server.
 */
export function createDuelPrompt({mount=document.body,onDecision=()=>{},onLater=()=>{},onResolved=()=>{},soundEnabled=()=>true}={}){
 const root=document.createElement("div");
 root.className="duel-prompt-overlay";root.hidden=true;
 root.setAttribute("role","presentation");
 root.innerHTML=`<section class="duel-prompt" role="dialog" aria-modal="true" aria-labelledby="duel-prompt-title" aria-describedby="duel-prompt-description">
 <div class="duel-prompt-eyebrow">BIG DADDY'S ARCADE</div>
 <h2 id="duel-prompt-title">⚔️ CHALLENGE YOUR RIVAL!!!</h2>
 <p id="duel-prompt-description" class="duel-prompt-callout"></p>
 <div data-duel-prompt-arena></div>
 <div class="duel-prompt-game"><span>THE BATTLEGROUND</span><strong data-duel-game></strong></div>
 <p class="duel-prompt-oath">ONE GAME. ONE CREDIT. ONE CHANCE.</p>
 <p data-duel-countdown class="duel-prompt-deadline"></p><p data-duel-deadline class="duel-prompt-deadline"></p>
 <div class="duel-prompt-actions">
 <button type="button" data-duel-action="accept">⚔️ ACCEPT DUEL</button>
 <button type="button" data-duel-action="decline">🐔 DECLINE DUEL</button>
 </div><button type="button" data-duel-action="later" class="duel-prompt-later">⏰ REMIND ME LATER</button>
 <p data-duel-completion class="duel-prompt-deadline"></p>
 <p data-duel-feedback class="duel-prompt-feedback" role="status" aria-live="polite"></p>
 </section>`;
 mount.append(root);
 const arena=makeDuelArena();root.querySelector("[data-duel-prompt-arena]").append(arena.element);
 let current=null,previousFocus=null,busy=false,finishTimer=null,epoch=0;
 const timer=setInterval(updateCountdown,1000);
 function updateCountdown(){if(!current||!Number.isFinite(current.deadline))return;const now=Date.now();q("[data-duel-countdown]").textContent=remainingText(current.deadline,now);q('[data-duel-action="later"]').textContent="⏰ SNOOZE "+Math.max(1,Math.ceil((snoozeUntil(current.deadline,now)-now)/60000))+" MIN";}
 const q=s=>root.querySelector(s);
 function play(kind){playDuelSound(kind,soundEnabled);}
 function close(){epoch++;if(finishTimer!==null){clearTimeout(finishTimer);finishTimer=null;}root.hidden=true;current=null;busy=false;q("[data-duel-feedback]").textContent="";previousFocus?.focus?.();}
 function show(challenge){
  if(!challenge||typeof challenge.id!=="string"||!challenge.id||typeof challenge.challenger!=="string"||typeof challenge.game!=="string"||typeof challenge.acceptBy!=="string"||typeof challenge.submitBy!=="string")throw new TypeError("Incomplete verified duel prompt");
  if(!root.hidden)close();
  epoch++;current={...challenge};previousFocus=document.activeElement;busy=false;
  for(const button of root.querySelectorAll("button"))button.disabled=false;
  q(".duel-prompt-callout").textContent=challenge.challenger+" HAS CHALLENGED YOU TO A DUEL!!";
  q("[data-duel-game]").textContent=challenge.game;
  arena.update({mode:"pending",challenger:challenge.challenger,opponent:challenge.opponent,game:challenge.game,gameId:challenge.gameId,hasSnapshot:challenge.hasSnapshot,challengerBest:challenge.challengerBest,opponentBest:challenge.opponentBest});
  q("[data-duel-deadline]").textContent="RESPOND BY: "+challenge.acceptBy;
  q("[data-duel-completion]").textContent=completionDeadlineText(challenge.scoreDeadline)||"After accepting, submit your score by "+challenge.submitBy+".";
  q("[data-duel-feedback]").textContent="";
  updateCountdown();root.hidden=false;q('[data-duel-action="accept"]').focus();
 }
 async function decide(action){
  if(!current||busy)return;
  if(action==="later"){onLater(current.id);close();return;}
  busy=true;
  const decisionEpoch=epoch;
  for(const button of root.querySelectorAll("button"))button.disabled=true;
  try{
   // Only a successful authenticated server response permits celebration.
   const result=await onDecision({challengeId:current.id,action});
   if(decisionEpoch!==epoch)return; // Prompt was closed or replaced while awaiting.
   if(result?.ok!==true)throw new Error("The Duel response could not be verified.");
   play(action);
   q("[data-duel-feedback]").textContent=action==="accept"?"⚔️ GET READY!... FIGHT!!!":"🐔 BAWK! BAWK! BAWK! YOU TALKED THE TALK… THEN BAWKED THE BAWK!";
   const resolvedId=current.id;
   current=null;
   finishTimer=setTimeout(()=>{finishTimer=null;close();onResolved(resolvedId);},1800);
  }catch{
   if(decisionEpoch!==epoch)return;
   q("[data-duel-feedback]").textContent="Unable to save your answer. Please try again.";
   busy=false;
  }finally{
   if(decisionEpoch===epoch)for(const button of root.querySelectorAll("button"))button.disabled=false;
  }
 }
 root.addEventListener("click",e=>{const action=e.target.closest("[data-duel-action]")?.dataset.duelAction;if(action)void decide(action);});
 root.addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();return;}if(e.key!=="Tab")return;const buttons=[...root.querySelectorAll("button:not(:disabled)")];const i=buttons.indexOf(document.activeElement);if(e.shiftKey&&i===0){e.preventDefault();buttons.at(-1).focus();}else if(!e.shiftKey&&i===buttons.length-1){e.preventDefault();buttons[0].focus();}});
 return {show,close,destroy(){clearInterval(timer);close();root.remove();}};
}
