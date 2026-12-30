/* Notification destinations: only fixed, local, known sections. */
(()=>{
 let last='',pending=false;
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
  if(!hash){last='';pending=false;return;}
  if(document.hidden){pending=true;return;}
  if(hash===last&&!pending)return;
  pending=false;last=hash;
  const [kind,query='']=hash.slice(1).split('?');
  const p=new URLSearchParams(query);
  if(kind!=='legends-inbox'||!p.has('moment'))delete window.arcadePendingMoment;
  const scroll=id=>document.getElementById(id)?.scrollIntoView({block:'start'});
  const open=id=>{const panel=document.getElementById(id);if(panel)panel.open=true;};
  const feed=category=>{open('legends-hub-entry');document.getElementById('legends-feed-tab')?.click();document.querySelector('[data-inbox-filter="'+category+'"]')?.click();};
  const attract=document.getElementById('arcade-attract');if(attract&&!attract.hidden)document.getElementById('arcade-attract-exit')?.dispatchEvent(new Event('pointerdown',{bubbles:true}));
  // An already-open read-only overlay can cover the intended notification.
  // Use its own close action to preserve focus/scroll cleanup; don't dismiss forms.
  for(const [id,close,keep] of [
   ['achievement-showcase-dialog','achievement-showcase-close','achievements'],
   ['trophy-hunters-dialog','trophy-hunters-close',''],
   ['player-dialog','player-close',''],
   ['leaders-dialog','leaders-close','']
  ]){
   const panel=document.getElementById(id);
   if(kind!==keep&&panel&&!panel.hidden)document.getElementById(close)?.click();
  }
  const news=document.querySelector('.arcade-news-overlay:not([hidden])');
  if(kind!=='news'&&news)news.querySelector('.arcade-news-close')?.click();
  if(kind==='duel'){scroll('arcade-duel-entry');}
  else if(kind==='medals'){
   feed('medals');
   const score=p.get('score');
   if(score&&/^\d+$/.test(score)){window.arcadePendingMedal=score;window.dispatchEvent(new Event('arcade-medal-link'));}
   if(!score||window.arcadePendingMedal)scroll('legends-community-activity');
  }else if(kind==='thursday'){open('thursday-challenge-panel');scroll('thursday-challenge-panel');void dated(kind,p,hash);}
  else if(kind==='daily'||kind==='monthly'){
   document.querySelector('[data-showcase-page="'+(kind==='daily'?0:1)+'"]')?.click();scroll('arcade-showcase');if(kind==='monthly')void dated(kind,p,hash);
  }else if(kind==='news'){document.getElementById('arcade-news-open')?.click();}
  else if(kind==='community'){feed('social');window.arcadeOpenCommunity?.();scroll('arcade-community');}
  else if(kind==='legends-inbox'){open('legends-hub-entry');document.getElementById('legends-inbox-tab')?.click();scroll('legends-hub-entry');
   const moment=p.get('moment');if(moment&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(moment)){
    if(window.arcadeOpenMoments&&window.__arcadeVerifiedPlayerPass){delete window.arcadePendingMoment;window.arcadeOpenMoments(moment);}
    else window.arcadePendingMoment=moment;
   }
  }
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',route);else route();
 window.addEventListener('hashchange',()=>{last='';route();});
 // A suspended PWA can process the hash before its UI is visible. Replay the
 // actual hash event on resume so independent achievement/inbox handlers also run.
 function resume(){if(!document.hidden&&pending){last='';pending=false;window.dispatchEvent(new Event('hashchange'));}else route();}
 window.addEventListener('pageshow',resume);
 window.addEventListener('focus',resume);
 document.addEventListener('visibilitychange',resume);
 // Handle both SDK and direct service-worker click delivery.
 let recentClick=null;
 window.arcadeHandleNotificationClick=event=>{
  const target=globalThis.arcadeNotificationTarget?.resolve(event,location.origin);
  if(!target)return;
  const root='/big-daddys-arcade/';
  const duel=target.pathname===root+'duel.html';
  const id=event?.notification?.notificationId||event?.notification?.id;
  if(id&&recentClick?.id===id&&recentClick.url===target.href&&Date.now()-recentClick.at<2000)return;
  recentClick={id,url:target.href,at:Date.now()};
  if(duel||![root,root+'index.html'].includes(location.pathname)){
   if(location.href===target.href)location.reload();else location.assign(target.href);
   return;
  }
  if(location.hash!==target.hash){pending=true;location.hash=target.hash;}
  else {last='';pending=true;if(!document.hidden)window.dispatchEvent(new Event('hashchange'));}
 };
 globalThis.navigator?.serviceWorker?.addEventListener('message',event=>{
  if(event.data?.type==='arcade-notification-click')window.arcadeHandleNotificationClick(event.data.click);
 });
 if(window.arcadePendingNotificationClick){const click=window.arcadePendingNotificationClick;delete window.arcadePendingNotificationClick;window.arcadeHandleNotificationClick(click);}
})();
