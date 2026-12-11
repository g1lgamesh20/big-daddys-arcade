(()=>{
 const url='https://jrqzwlowxofnyqpmjgkg.supabase.co/functions/v1/fight-club-event';
 const key='sb_publishable_AYOK3FB6Kw0Oun_Sugq1wQ_brAZ3VRi';
 const el=(tag,text)=>{const x=document.createElement(tag);if(text)x.textContent=text;return x};
 const rules={mortal_kombat:'Single elimination. Standard versus settings, best of three rounds.',three_lives:'One shared credit per team. Each player plays one life; stop at the third death.',king:'Dethrone the reigning king. Last king standing wins.',boss_battle:'Boss sets the target; highest qualifying score wins.',boss_raid:'Beat the boss score to deal a hit. A failed attempt costs one shared life.',tag_team:'Random teams compete; declare the winning team.',relay:'Each teammate plays a different assigned game; declare the winning team.'};
 let client=null,operator=false,verifiedToken='',last='',busy=false,selected=new Set(),roster=[],current=null,authSeq=0;
 const root=()=>document.getElementById('fight-club-live');
 const week=()=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));const d=new Date(p.year+'-'+p.month+'-'+p.day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+3)%7);return d.toISOString().slice(0,10)};
 async function api(body,token=''){const r=await fetch(url,{method:body?'POST':'GET',headers:{apikey:key,...(body?{'Content-Type':'application/json',Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});const d=await r.json();if(!r.ok||!d.ok)throw Error(d.reason||'Request unavailable');return d;}
 async function authorize(){const seq=++authSeq;operator=false;verifiedToken='';last='';render();if(!client)return;try{const {data}=await client.auth.getSession();const token=data.session?.access_token;if(!token)return;const d=await api({action:'authorize'},token);if(seq!==authSeq)return;operator=d.operator===true;verifiedToken=operator?token:'';last='';render();}catch{if(seq===authSeq){operator=false;verifiedToken='';last='';render();}}}
 window.arcadeMountFightClubAuth=supabase=>{client=supabase;client.auth.onAuthStateChange(()=>setTimeout(authorize,0));authorize();};
 window.dispatchEvent(new Event('arcade-fight-club-ready'));
 async function refresh(){if(busy)return;const host=root();if(!host)return;const feed=window.arcadeThursdayChampion;if(feed?.event!=='fight_club'||feed.week!==week()){host.hidden=true;current=null;last='';return;}host.hidden=false;try{const d=await api();const next=(d.events||[]).find(x=>x.week===feed.week)||{week:feed.week,record:null,revision:0};if(current?.week!==next.week)selected.clear();current=next;if(!roster.length&&operator){const r=await fetch('./legends.json?t='+Date.now(),{cache:'no-store'});if(r.ok)roster=[...new Set((await r.json()).standings.map(p=>p.player))].sort();}render();}catch{if(!current)host.textContent='Fight Club details temporarily unavailable.';}}
 async function send(action,extra){if(!operator||busy||!current)return;busy=true;render(true);try{const d=await api({action,week:current.week,revision:current.revision,...extra},verifiedToken);current=d.event;selected.clear();last='';}catch(e){alert('Fight Club: '+e.message);}finally{busy=false;last='';await refresh();render();}}
 function render(force=false){const host=root();if(!host||host.hidden||!current)return;const r=current.record;const signature=[current.week,current.revision,operator,busy,roster.length].join(':');if(!force&&signature===last)return;last=signature;host.replaceChildren();
  const button=(label,fn,parent=host)=>{const b=el('button',label);b.type='button';b.disabled=busy;b.style.cssText='padding:10px;margin:4px;border:1px solid #ff69b4;border-radius:8px;background:#32102c;color:white;font-weight:800';b.onclick=fn;parent.append(b);return b};
  if(r){host.append(el('h3',r.event_name),el('p',(r.games||[]).map(g=>g.name).join(' • ')),el('p',rules[r.event_id]||'Play and declare the winner.'));
   if(r.teams?.length)for(const t of r.teams)host.append(el('p',t.id.toUpperCase()+': '+t.players.join(' → ')));
   else host.append(el('p','Playing order: '+r.order.join(' → ')));
   if(r.bracket)host.append(el('p','Opening matchups: '+r.bracket.map(x=>x.join(' vs ')).join(' | ')));
   if(r.boss)host.append(el('p','Boss: '+r.boss+(r.boss_hp?' • '+r.boss_hp+' HP • 3 shared lives':'')));
   if(r.status==='completed')host.append(el('h3','🏆 WINNER: '+r.winners.join(', ')));
  }else host.append(el('p','The event will be revealed when Big Daddy selects the attending players.'));
  if(!operator)return;
  const controls=el('section');controls.style.cssText='border:1px solid #e85ca8;padding:12px;margin-top:12px;border-radius:10px;background:#230d25';host.append(controls);controls.append(el('h3','🤖 BIG DADDY — FIGHT CLUB CONTROL ROOM'));
  if(!r){controls.append(el('p','Who is in attendance?'));const grid=el('div');grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(74px,1fr));gap:5px';controls.append(grid);const count=el('p',selected.size+' selected');
   for(const p of roster){const b=button('',()=>{selected.has(p)?selected.delete(p):selected.add(p);b.setAttribute('aria-pressed',String(selected.has(p)));b.style.borderColor=selected.has(p)?'#ffef45':'#ff69b4';count.textContent=selected.size+' selected';},grid);const img=el('img');img.src='player-portraits/'+encodeURIComponent(p)+'.png';img.alt='';img.loading='lazy';img.onerror=()=>img.remove();img.style.cssText='width:48px;height:48px;object-fit:contain;image-rendering:pixelated';b.append(img,el('div',p));b.setAttribute('aria-pressed',String(selected.has(p)));if(selected.has(p))b.style.borderColor='#ffef45';}
   controls.append(count);button('REVEAL EVENT',()=>{if(selected.size<2||selected.size>15)return alert('Select 2–15 players');send('begin',{players:[...selected]});},controls);return;
  }
  const opts=r.teams?.length?r.teams.map(t=>[t.id,t.players.join(' / ')]):r.event_id==='boss_raid'?[['boss','Boss — '+r.boss],['challengers','Challengers']]:r.participants.map(p=>[p,p]);
  controls.append(el('p',r.status==='completed'?'Correct the result if needed:':'Who won?'));
  for(const [id,label] of opts)button(label,()=>{if(confirm((r.status==='completed'?'Correct winner to ':'Declare winner: ')+label+'?'))send(r.status==='completed'?'correct':'finish',{winner:id});},controls);
 }
 setInterval(refresh,10000);window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});refresh();
})();