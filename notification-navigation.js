/* Notification destinations: only fixed, local, known sections. */
(()=>{
 let last='';
 const read=async path=>{const r=await fetch(path,{cache:'no-store'});if(!r.ok)throw Error('Unavailable');return r.json();};
 async function dated(kind,p,hash){
  const date=p.get('date'),mode=p.get('mode');if(!date||!(kind==='thursday'?/^\d{4}-\d{2}-\d{2}$/:/^\d{4}-\d{2}$/).test(date))return;
  let title=kind==='thursday'?'THURSDAY CHALLENGE':'GAME OF THE MONTH',lines=[];
  try{
   if(kind==='thursday'){
    const live=await read('./thursday-challenge.json');const item=live.week===date?live:(await read('./thursday-winners.json')).weeks.find(x=>x.week===date);
    if(!item)throw Error('Unavailable');if(mode!=='results'&&live.week===date)return;
    lines=[item.game||'Arcade Olympics',...(item.winner?[item.winner.player+' — '+Number(item.winner.score).toLocaleString()+' POINTS']:['No verified champion recorded.'])];
   }else{
    if(mode==='results'){const item=(await read('./monthly-final-results.json')).months?.[date];if(item?.status!=='final_verified')throw Error('Unavailable');lines=[item.game||'Finalized podium',...(item.podium||[]).map(r=>'#'+r.rank+' '+r.player+' — '+Number(r.score).toLocaleString())];}
    else{const live=await read('./monthly-challenge-live.json');if(live.month===date)return;const item=(await read('./published-monthly-challenge-history.json')).months?.[date];if(!item)throw Error('Unavailable');lines=[item.game,'Starting record: '+Number(item.starting_record).toLocaleString(),'Benchmark: '+Number(item.benchmark).toLocaleString()];}
   }
  }catch{lines=['The archived event is not currently available.'];}
  if(location.hash!==hash)return;
  document.getElementById('notification-event-detail')?.remove();
  const box=document.createElement('dialog');box.id='notification-event-detail';box.style.cssText='background:#170b2d;color:white;border:2px solid #76ff5a;border-radius:16px;padding:20px;max-width:min(85vw,480px)';
  const heading=document.createElement('h2');heading.textContent=title+' — '+date;box.append(heading);
  for(const line of lines){const row=document.createElement('p');row.textContent=line;box.append(row);}
  const close=document.createElement('button');close.textContent='CLOSE';close.onclick=()=>box.close();box.append(close);box.onclose=()=>box.remove();document.body.append(box);box.showModal();
 }
 function route(){
  const hash=location.hash;
  if(!hash||hash===last)return;
  last=hash;
  const [kind,query='']=hash.slice(1).split('?');
  const p=new URLSearchParams(query);
  const scroll=id=>document.getElementById(id)?.scrollIntoView({block:'start'});
  const open=id=>{const panel=document.getElementById(id);if(panel)panel.open=true;};
  const feed=()=>{open('legends-hub-entry');document.getElementById('legends-feed-tab')?.click();};
  const attract=document.getElementById('arcade-attract');if(attract&&!attract.hidden)document.getElementById('arcade-attract-exit')?.click();
  if(kind==='medals'){
   feed();
   const score=p.get('score');
   if(score&&/^\d+$/.test(score)){window.arcadePendingMedal=score;window.dispatchEvent(new Event('arcade-medal-link'));}
   scroll('medal-feed');
  }else if(kind==='thursday'){open('thursday-challenge-panel');scroll('thursday-challenge-panel');void dated(kind,p,hash);}
  else if(kind==='daily'||kind==='monthly'){
   document.querySelector('[data-showcase-page="'+(kind==='daily'?0:1)+'"]')?.click();scroll('arcade-showcase');if(kind==='monthly')void dated(kind,p,hash);
  }else if(kind==='news'){document.getElementById('arcade-news-open')?.click();}
  else if(kind==='community'){feed();scroll('arcade-community');}
  else if(kind==='legends-inbox'){open('legends-hub-entry');if(document.getElementById('legends-inbox-panel')?.hidden)document.getElementById('legends-inbox-tab')?.click();scroll('legends-hub-entry');}
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',route);else route();
 window.addEventListener('hashchange',()=>{last='';route();});
 window.addEventListener('pageshow',route);
 // Handle both SDK and direct service-worker click delivery.
 let recentClick=null;
 window.arcadeHandleNotificationClick=event=>{
  const raw=event?.result?.url||event?.notification?.launchURL||event?.notification?.url||event?.notification?.data?.url;
  if(typeof raw!=='string')return;
  let target;try{target=new URL(raw,location.href);}catch{return;}
  const root='/big-daddys-arcade/';
  if(target.origin!==location.origin)return;
  const home=[root,root+'index.html'].includes(target.pathname);
  const duel=target.pathname===root+'duel.html'&&(/^\?(?:challenge|result)=/.test(target.search));
  if(!(duel||(home&&/^#(?:achievements|duel|medals|thursday|daily|monthly|news|community|legends-inbox)(?:[?]|$)/.test(target.hash))))return;
  const id=event?.notification?.notificationId;
  if(id&&recentClick?.id===id&&recentClick.url===target.href&&Date.now()-recentClick.at<2000)return;
  recentClick={id,url:target.href,at:Date.now()};
  if(duel||![root,root+'index.html'].includes(location.pathname)){
   if(location.href===target.href)location.reload();else location.assign(target.href);
   return;
  }
  if(location.hash!==target.hash)location.hash=target.hash;
  else window.dispatchEvent(new Event('hashchange'));
 };
 globalThis.navigator?.serviceWorker?.addEventListener('message',event=>{
  if(event.data?.type==='arcade-notification-click')window.arcadeHandleNotificationClick(event.data.click);
 });
 if(window.arcadePendingNotificationClick){const click=window.arcadePendingNotificationClick;delete window.arcadePendingNotificationClick;window.arcadeHandleNotificationClick(click);}
})();
