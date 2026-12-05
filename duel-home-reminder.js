import {eligibleInvites,deadlineOf,remainingText,snoozeUntil,getSnooze,setSnooze,clearSnooze,duelUrl,completionDeadlineText} from './duel-reminder-core.js?v=completion-deadline-20261205';
import {playDuelSound} from './duel-sounds.js?v=20261205';
export function mountDuelHomeReminder({supabase}){
 const box=document.getElementById('arcade-duel-entry');if(!box)return;
 const link=box.querySelector('a'),summary=box.querySelector('[data-duel-summary]'),note=box.querySelector('[data-duel-note]');
 const dialog=document.createElement('dialog');dialog.className='arcade-duel-reminder';
 dialog.setAttribute('aria-labelledby','duel-reminder-title');
 dialog.innerHTML='<h2 id="duel-reminder-title">⚔️ YOU HAVE BEEN CHALLENGED!</h2><strong data-reminder-challenger></strong><h3 data-reminder-game></h3><p data-reminder-time></p><p data-reminder-deadline></p><button type="button" data-reminder-view>⚔️ VIEW CHALLENGE</button><button type="button" data-reminder-snooze>⏰ SNOOZE</button><p data-reminder-completion style="font-size:.85rem;line-height:1.5;color:#dfd1ef;margin:14px 0 0"></p>';
 document.body.append(dialog);
 let pending=[],current=null,generation=0,busy=false,closed=false;
 const q=s=>dialog.querySelector(s);
 const hide=()=>{if(dialog.open)dialog.close();current=null;};
 function reset(){pending=[];hide();box.classList.remove('duel-incoming');link.href='./duel.html';summary.textContent='⚔️ CHALLENGE YOUR RIVAL!!!';note.textContent='ONE GAME. ONE CREDIT. ONE CHANCE. • LIVE PRE-TEST';}
 function tick(){
  const now=Date.now();pending=eligibleInvites(pending,now);
  if(!pending.length){reset();return;}
  const first=pending[0];box.classList.add('duel-incoming');link.href=duelUrl(first.id);
  summary.textContent='⚔️ '+pending.length+' '+(pending.length===1?'NEW CHALLENGE':'NEW CHALLENGES')+' — VIEW CHALLENGE';
  note.textContent=first.challenger_name+' • '+first.game_name+' • '+remainingText(deadlineOf(first),now);
  if(current&&!pending.some(x=>x.id===current.id))hide();
  if(!current&&!document.hidden&&!document.querySelector('dialog[open]')){
   const next=pending.find(x=>getSnooze(x.id)<=now);
   if(next){current=next;q('[data-reminder-challenger]').textContent=next.challenger_name+' HAS CHALLENGED YOU!';q('[data-reminder-game]').textContent=next.game_name;try{dialog.showModal();}catch{current=null;}}
  }
  if(current){q('[data-reminder-time]').textContent=remainingText(deadlineOf(current),now);q('[data-reminder-deadline]').textContent='Respond by '+new Date(deadlineOf(current)).toLocaleString('en-US',{timeZone:'America/New_York',weekday:'short',hour:'numeric',minute:'2-digit',timeZoneName:'short'});q('[data-reminder-completion]').textContent=completionDeadlineText(current.score_deadline);const ms=snoozeUntil(deadlineOf(current),now)-now;q('[data-reminder-snooze]').textContent='⏰ SNOOZE '+Math.max(1,Math.ceil(ms/60000))+' MIN';}
 }
 function go(id){clearSnooze(id);playDuelSound('accept');location.href=duelUrl(id);}
 q('[data-reminder-view]').addEventListener('click',()=>{if(current)go(current.id);});
 function snooze(){if(current)setSnooze(current.id,snoozeUntil(deadlineOf(current)));hide();tick();}
 q('[data-reminder-snooze]').addEventListener('click',snooze);
 dialog.addEventListener('cancel',e=>{e.preventDefault();snooze();});
 link.addEventListener('click',e=>{if(pending.length){e.preventDefault();go(pending[0].id);}});
 async function refresh(){
  if(closed||busy||document.hidden)return;busy=true;const ticket=generation;
  try{const {data:s}=await supabase.auth.getSession();if(ticket!==generation)return;if(!s?.session){reset();return;}
   const {data,error}=await supabase.rpc('arcade_duel_my_pending');
   if(ticket!==generation)return;if(error||!Array.isArray(data)){reset();return;}
   pending=eligibleInvites(data);tick();
  }catch{if(ticket===generation)reset();}finally{busy=false;if(ticket!==generation&&!closed)queueMicrotask(refresh);}
 }
 const onAuth=()=>{++generation;reset();queueMicrotask(refresh);};
 const auth=supabase.auth.onAuthStateChange(onAuth)?.data?.subscription;
 const foreground=()=>{if(!document.hidden)void refresh();};
 window.addEventListener('pageshow',foreground);window.addEventListener('focus',foreground);
 window.addEventListener('arcade-player-pass-activated',onAuth);window.addEventListener('arcade-player-pass-verification-started',onAuth);
 document.addEventListener('visibilitychange',foreground);
 const poll=setInterval(refresh,15000),clock=setInterval(tick,1000);void refresh();
 return ()=>{closed=true;++generation;clearInterval(poll);clearInterval(clock);auth?.unsubscribe();hide();dialog.remove();window.removeEventListener('pageshow',foreground);window.removeEventListener('focus',foreground);window.removeEventListener('arcade-player-pass-activated',onAuth);window.removeEventListener('arcade-player-pass-verification-started',onAuth);document.removeEventListener('visibilitychange',foreground);};
}
