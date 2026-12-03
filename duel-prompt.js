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
 <div class="duel-prompt-game"><span>THE BATTLEGROUND</span><strong data-duel-game></strong></div>
 <p class="duel-prompt-oath">ONE GAME. ONE CREDIT. ONE CHANCE.</p>
 <p data-duel-deadline class="duel-prompt-deadline"></p>
 <div class="duel-prompt-actions">
 <button type="button" data-duel-action="accept">⚔️ ACCEPT DUEL</button>
 <button type="button" data-duel-action="decline">🐔 DECLINE DUEL</button>
 </div><button type="button" data-duel-action="later" class="duel-prompt-later">⏰ REMIND ME LATER</button>
 <p data-duel-feedback class="duel-prompt-feedback" role="status" aria-live="polite"></p>
 </section>`;
 mount.append(root);
 let current=null,previousFocus=null,busy=false,audio=null,finishTimer=null,epoch=0;
 const q=s=>root.querySelector(s);
 function play(kind){
  if(!soundEnabled())return;
  try{
   const Context=window.AudioContext||window.webkitAudioContext;
   if(!Context)return;
   audio ||= new Context();
   if(audio.state==="suspended")void audio.resume();
   const t=audio.currentTime;
   const tone=(freq,at,duration,type="sawtooth")=>{
    const o=audio.createOscillator(),g=audio.createGain();
    o.type=type;o.frequency.setValueAtTime(freq,at);
    g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(.12,at+.012);
    g.gain.exponentialRampToValueAtTime(.0001,at+duration);
    o.connect(g).connect(audio.destination);o.start(at);o.stop(at+duration+.01);
   };
   if(kind==="accept"){tone(950,t,.48);tone(1400,t+.055,.52);tone(540,t+.14,.4);}
   if(kind==="decline"){for(let i=0;i<3;i++){tone(480,t+i*.23,.18,"square");tone(310,t+i*.23+.09,.13,"square");}}
  }catch{/* audio is optional */}
 }
 function close(){epoch++;if(finishTimer!==null){clearTimeout(finishTimer);finishTimer=null;}root.hidden=true;current=null;busy=false;q("[data-duel-feedback]").textContent="";previousFocus?.focus?.();}
 function show(challenge){
  if(!challenge||typeof challenge.id!=="string"||!challenge.id||typeof challenge.challenger!=="string"||typeof challenge.game!=="string"||typeof challenge.acceptBy!=="string"||typeof challenge.submitBy!=="string")throw new TypeError("Incomplete verified duel prompt");
  if(!root.hidden)close();
  epoch++;current={...challenge};previousFocus=document.activeElement;busy=false;\n  for(const button of root.querySelectorAll("button"))button.disabled=false;
  q(".duel-prompt-callout").textContent=challenge.challenger+" HAS CHALLENGED YOU TO A DUEL!!";
  q("[data-duel-game]").textContent=challenge.game;
  q("[data-duel-deadline]").textContent="RESPOND BY: "+challenge.acceptBy+" • SUBMIT BY: "+challenge.submitBy;
  q("[data-duel-feedback]").textContent="";
  root.hidden=false;q('[data-duel-action="accept"]').focus();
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
   if(decisionEpoch!==epoch)return; // Prompt was closed or replaced while awaiting.\n   if(result?.ok!==true)throw new Error("The Duel response could not be verified.");
   play(action);
   q("[data-duel-feedback]").textContent=action==="accept"?"⚔️ GET READY!... FIGHT!!!":"🐔 BAWK! BAWK! BAWK! YOU TALKED THE TALK… THEN BAWKED THE BAWK!";
   const resolvedId=current.id;
   current=null;
   finishTimer=setTimeout(()=>{finishTimer=null;close();onResolved(resolvedId);},1800);
  }catch{
   if(decisionEpoch!==epoch)return;\n   q("[data-duel-feedback]").textContent="Unable to save your answer. Please try again.";
   busy=false;
  }finally{
   if(decisionEpoch===epoch)for(const button of root.querySelectorAll("button"))button.disabled=false;
  }
 }
 root.addEventListener("click",e=>{const action=e.target.closest("[data-duel-action]")?.dataset.duelAction;if(action)void decide(action);});
 root.addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();return;}if(e.key!=="Tab")return;const buttons=[...root.querySelectorAll("button:not(:disabled)")];const i=buttons.indexOf(document.activeElement);if(e.shiftKey&&i===0){e.preventDefault();buttons.at(-1).focus();}else if(!e.shiftKey&&i===buttons.length-1){e.preventDefault();buttons[0].focus();}});
 return {show,close,destroy(){close();root.remove();}};
}
