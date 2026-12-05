export const DUEL_ID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const deadlineOf=row=>Math.min(Date.parse(row?.accept_deadline),Date.parse(row?.score_deadline));
export function eligibleInvites(rows,now=Date.now()){
 return (Array.isArray(rows)?rows:[]).filter(r=>r?.status==='pending'&&DUEL_ID.test(r.id)&&typeof r.challenger_name==='string'&&typeof r.game_name==='string'&&Number.isFinite(deadlineOf(r))&&deadlineOf(r)>now).sort((a,b)=>deadlineOf(a)-deadlineOf(b));
}
export function remainingText(deadline,now=Date.now()){
 const seconds=Math.max(0,Math.ceil((deadline-now)/1000));
 if(!seconds)return 'RESPONSE WINDOW CLOSED';
 const h=Math.floor(seconds/3600),m=Math.floor(seconds%3600/60),s=seconds%60;
 return 'YOU HAVE '+(h?h+'H ':'')+m+'M '+String(s).padStart(2,'0')+'S TO RESPOND';
}
export function snoozeUntil(deadline,now=Date.now()){
 if(deadline<=now)return now;
 // Wake five minutes before expiry, or in one minute when already urgent.
 return Math.min(now+3600000,deadline>now+300000?deadline-300000:now+60000,deadline);
}
const key=id=>'arcade-duel-snooze:'+id;
export function getSnooze(id,storage=globalThis.localStorage){
 try{return DUEL_ID.test(id)?Number(storage.getItem(key(id)))||0:0;}catch{return 0;}
}
export function setSnooze(id,until,storage=globalThis.localStorage){
 try{if(DUEL_ID.test(id))storage.setItem(key(id),String(until));}catch{}
}
export function clearSnooze(id,storage=globalThis.localStorage){
 try{if(DUEL_ID.test(id))storage.removeItem(key(id));}catch{}
}
export function duelUrl(id){return './duel.html'+(DUEL_ID.test(id)?'?challenge='+encodeURIComponent(id):'');}

export function completionDeadlineText(value){
 const stamp=typeof value==='number'?value:Date.parse(value);
 if(!Number.isFinite(stamp))return '';
 const timeZone='America/New_York';
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone,hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(stamp).map(p=>[p.type,p.value]));
 const midnight=parts.hour==='00'&&parts.minute==='00'&&parts.second==='00'&&stamp%1000===0;
 const day=new Intl.DateTimeFormat('en-US',{timeZone,weekday:'long',month:'long',day:'numeric',year:'numeric'}).format(midnight?stamp-1:stamp);
 const time=midnight?'midnight at the end of '+day+' (Eastern time)':day+' at '+new Intl.DateTimeFormat('en-US',{timeZone,hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(stamp);
 return 'After accepting, you have until '+time+' to complete your challenge and submit your score.';
}
