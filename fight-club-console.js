(()=>{
 const url='https://jrqzwlowxofnyqpmjgkg.supabase.co/functions/v1/fight-club-event';
 const key='sb_publishable_AYOK3FB6Kw0Oun_Sugq1wQ_brAZ3VRi';
 const el=(tag,text)=>{const x=document.createElement(tag);if(text)x.textContent=text;return x};
 const rules={mortal_kombat:'Single elimination. Standard versus settings, best of three rounds.',three_lives:'One shared credit per team. Each player plays one life; stop at the third death.',king:'Dethrone the reigning king. Last king standing wins.',boss_battle:'Boss sets the target; highest qualifying score wins.',boss_raid:'Beat the boss score to deal a hit. A failed attempt costs one shared life.',tag_team:'Teams of two play the same game. Each teammate plays one independent credit (no continues). Add both scores; highest total wins. Tied teams play a sudden-death attempt to determine the winner.',relay:'All teams play the same revealed games, one per teammate. Strategize together: choose who plays each game based on your strengths, with one credit per player and no continues. The highest score in each game earns one team point; tied high scores are replayed by the tied players until one wins that point. Most points wins. If teams tie overall, randomly select a sudden-death game and have each tied team nominate one player; highest score wins, repeating if tied.'};
 let christmasMenu=false,christmasSelected=new Set(),replayMenu=false,client=null,operator=false,verifiedToken='',last='',busy=false,selected=new Set(),roster=[],current=null,authSeq=0,eligibility=null,eligibilitySeq=0,chosenEvent='';
 const clearEligibility=()=>{eligibility=null;eligibilitySeq++;chosenEvent='';};
 const eligibilityKey=()=>[current?.week,current?.revision,authSeq,selected.size].join(':');
 async function getEligibility(){
  const count=selected.size;if(!operator||!replayMenu||!current||busy||count<2||count>15)return;
  const key=eligibilityKey();if(eligibility?.key===key)return;
  const seq=++eligibilitySeq;eligibility={key,status:'loading'};
  try{
   const data=await api({action:'eligible',week:current.week,attendance:count},verifiedToken);
   if(seq!==eligibilitySeq||!operator||!replayMenu||key!==eligibilityKey())return;
   if(!Array.isArray(data.choices)||data.choices.some(c=>!c||typeof c.id!=='string'||typeof c.label!=='string')||typeof data.same_available!=='boolean')throw Error('Invalid eligibility response');
   eligibility={key,status:'ready',choices:data.choices,same:data.same_available};
   if(!data.choices.some(c=>c.id===chosenEvent))chosenEvent=data.choices[0]?.id||'';
  }catch{
   if(seq!==eligibilitySeq||!operator||!replayMenu||key!==eligibilityKey())return;
   eligibility={key,status:'error'};
  }
  render(true);
 }
 const teamLabel=t=>t.name?'Team '+t.name:t.id.replace(/^team(\d+)$/i,'Team $1');
 const winnerOptions=r=>r.teams?.length?r.teams.map(t=>[t.id,(r.multiplayer?teamLabel(t)+' — ':'')+t.players.join(' / ')]):r.event_id==='boss_raid'?[['boss','Boss — '+r.boss],['challengers','Challengers']]:r.participants.map(p=>[p,p]);
 const winnerLabel=r=>r.multiplayer&&r.teams?.length?(winnerOptions(r).find(([id])=>id===r.winner)?.[1]||r.winners.join(', ')):r.winners.join(', ');
 function renderMultiplayer(host,r){
  const m=r.multiplayer;
  if(m.variant)host.append(el('h4',m.variant));
  if(m.theme)host.append(el('h4',m.theme));
  host.append(el('p',m.simultaneous_players+' players at once • '+(m.hardware==='pong_table'?'Pong table':'Arcade cabinet')));
  host.append(el('h4','How to play'),el('p',m.rule),el('h4','Qualification / winning'),el('p',m.qualification));
  if(r.teams?.length){
   host.append(el('h4',m.theme==='Adventuring Party'?'Adventuring parties':'Teams'));
   for(const t of r.teams)host.append(el('p',teamLabel(t)+': '+t.players.join(' / ')));
  }
  if(r.heats?.length){
   host.append(el('h4','Opening groups'));
   for(const [i,heat] of r.heats.entries()){
    const members=heat.map(p=>{const character=r.teams?.find(t=>t.name&&t.players.includes(p));return character?p+' ('+character.name+')':p;});
    host.append(el('p','Heat '+(i+1)+': '+members.join(' / ')));
   }
  }else if(!r.teams?.length)host.append(el('p','Playing order: '+(r.order||[]).join(' → ')));
 }
 const root=()=>document.getElementById('fight-club-live');
 const week=()=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));const d=new Date(p.year+'-'+p.month+'-'+p.day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+3)%7);return d.toISOString().slice(0,10)};
 async function api(body,token=''){const r=await fetch(url,{method:body?'POST':'GET',headers:{apikey:key,...(body?{'Content-Type':'application/json',Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});const d=await r.json();if(!r.ok||!d.ok)throw Error(d.reason||'Request unavailable');return d;}
 async function authorize(){const seq=++authSeq;clearEligibility();operator=false;verifiedToken='';last='';render();if(!client)return;try{const {data}=await client.auth.getSession();const token=data.session?.access_token;if(!token)return;const d=await api({action:'authorize'},token);if(seq!==authSeq)return;operator=d.operator===true;verifiedToken=operator?token:'';last='';render();}catch{if(seq===authSeq){operator=false;verifiedToken='';last='';render();}}}
 window.arcadeMountFightClubAuth=supabase=>{client=supabase;client.auth.onAuthStateChange(()=>setTimeout(authorize,0));authorize();};
 window.dispatchEvent(new Event('arcade-fight-club-ready'));
 async function refresh(){if(busy)return;const host=root();if(!host)return;const feed=window.arcadeThursdayChampion;if(feed?.event!=='fight_club'||feed.week!==week()){host.hidden=true;current=null;last='';replayMenu=false;clearEligibility();return;}host.hidden=false;try{const d=await api();const next=(d.events||[]).find(x=>x.week===feed.week)||{week:feed.week,record:null,revision:0};if(current?.week!==next.week||current?.revision!==next.revision){selected.clear();replayMenu=false;christmasMenu=false;clearEligibility();}current=next;if(!roster.length&&operator){const r=await fetch('./legends.json?t='+Date.now(),{cache:'no-store'});if(r.ok)roster=[...new Set((await r.json()).standings.map(p=>p.player))].sort();}render();}catch{if(!current)host.textContent='Fight Club details temporarily unavailable.';}}
 async function send(action,extra){if(!operator||busy||!current)return;busy=true;render(true);try{const d=await api({action,week:current.week,revision:current.revision,...extra},verifiedToken);current=d.event;selected.clear();replayMenu=false;christmasMenu=false;clearEligibility();last='';}catch(e){alert('Fight Club: '+e.message);}finally{busy=false;last='';await refresh();render();}}
 function render(force=false){const host=root();if(!host||host.hidden||!current)return;const official=current.record?.status==='attendance_only'?null:current.record,rounds=official?.bonus_rounds||[],r=rounds.at(-1)||official;const signature=[current.week,current.revision,operator,busy,roster.length].join(':');if(!force&&signature===last)return;last=signature;host.replaceChildren();
  const button=(label,fn,parent=host)=>{const b=el('button',label);b.type='button';b.disabled=busy;b.style.cssText='padding:10px;margin:4px;max-width:100%;overflow-wrap:anywhere;min-height:44px;border:1px solid #ff69b4;border-radius:8px;background:#32102c;color:white;font-weight:800';b.onclick=fn;parent.append(b);return b};
  if(r){if(rounds.length){host.append(el('h3','OFFICIAL CHAMPION: '+winnerLabel(official)),el('h4','BONUS ROUND '+rounds.length+' — JUST FOR FUN'));for(const [i,round] of rounds.entries())if(i<rounds.length-1&&round.status==='completed')host.append(el('p','Bonus '+(i+1)+': '+round.event_name+' / '+(round.games||[]).map(g=>g.name).join(', ')+' — '+winnerLabel(round)));}host.append(el('h3',r.event_name),el('p',(r.games||[]).map(g=>g.name).join(' • ')));
   if(!r.multiplayer)host.append(el('p',rules[r.event_id]||'Play and declare the winner.'));
   if(r.multiplayer)renderMultiplayer(host,r);
   else{
   if(r.event_id==='relay')host.append(el('h4','STRATEGY HUDDLE — CHOOSE YOUR SPECIALISTS'),el('p','Your team chooses its own game assignments. Each player must cover one distinct revealed game; agree on your lineup before starting.'));
   if(r.teams?.length)for(const t of r.teams)host.append(el('p',t.id.toUpperCase()+': '+t.players.join(r.event_id==='relay'||r.event_id==='tag_team'?' / ':' → ')));
   else host.append(el('p','Playing order: '+r.order.join(' → ')));
   if(r.bracket)host.append(el('p','Opening matchups: '+r.bracket.map(x=>x.join(' vs ')).join(' | ')));
   if(r.boss)host.append(el('p','Boss: '+r.boss+(r.boss_hp?' • '+r.boss_hp+' HP • 3 shared lives':'')));
   }
   if(r.status==='completed')host.append(el('h3','🏆 WINNER: '+winnerLabel(r)));
  }else host.append(el('p','The event will be revealed when Big Daddy selects the attending players.'));
  if(official?.replay_closed)host.append(el('p','Fight Club has ended for tonight.'));
  if(current.week==='2026-12-17'){host.append(el('h3','🎄 Christmas Fellowship 2026'),el('p','“Gay happy meetings” — Legacy achievement for attending the December 17 fellowship, whether or not you compete.'));}
  if(!operator)return;
  const controls=el('section');controls.style.cssText='border:1px solid #e85ca8;padding:12px;margin-top:12px;border-radius:10px;background:#230d25';host.append(controls);controls.append(el('h3','🤖 BIG DADDY — FIGHT CLUB CONTROL ROOM'));
  if(current.week==='2026-12-17'){
   const panel=el('section');panel.style.cssText='border:1px solid #d4af37;padding:10px;margin:8px 0;border-radius:8px';controls.append(panel);
   const saved=current.record?.christmas_fellowship_attendees||[];
   panel.append(el('h4','🎄 CHRISTMAS FELLOWSHIP ATTENDANCE'),el('p',saved.length+' confirmed attendees — separate from Fight Club participants.'));
   if(!christmasMenu)button('CONFIRM FELLOWSHIP ATTENDANCE',()=>{christmasSelected=new Set(saved);christmasMenu=true;render(true);},panel);
   else{
    panel.append(el('p','Select everyone physically attending, including non-competitors.'));
    const count=el('p',christmasSelected.size+' selected'),grid=el('div');panel.append(grid,count);
    for(const p of roster){const b=button(p,()=>{christmasSelected.has(p)?christmasSelected.delete(p):christmasSelected.add(p);b.setAttribute('aria-pressed',String(christmasSelected.has(p)));b.style.borderColor=christmasSelected.has(p)?'#ffef45':'#ff69b4';count.textContent=christmasSelected.size+' selected';},grid);b.setAttribute('aria-pressed',String(christmasSelected.has(p)));if(christmasSelected.has(p))b.style.borderColor='#ffef45';}
    button('SAVE FELLOWSHIP ATTENDANCE',()=>{if(confirm('Confirm Christmas Fellowship attendance for '+christmasSelected.size+' people? This replaces the previous attendance list.'))send('christmas_attendance',{players:[...christmasSelected]});},panel);
    button('CANCEL',()=>{christmasMenu=false;render(true);},panel);
    return;
   }
  }
  if(!r||replayMenu){controls.append(el('p',r?'Who is playing the next bonus round?':'Who is in attendance?'));const grid=el('div');grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(74px,1fr));gap:5px';controls.append(grid);const count=el('p',selected.size+' selected');
   for(const p of roster){const b=button('',()=>{selected.has(p)?selected.delete(p):selected.add(p);b.setAttribute('aria-pressed',String(selected.has(p)));b.style.borderColor=selected.has(p)?'#ffef45':'#ff69b4';count.textContent=selected.size+' selected';if(replayMenu)render(true);},grid);const img=el('img');img.src='player-portraits/'+encodeURIComponent(p)+'.png';img.alt='';img.loading='lazy';img.onerror=()=>img.remove();img.style.cssText='width:48px;height:48px;object-fit:contain;image-rendering:pixelated';b.append(img,el('div',p));b.setAttribute('aria-pressed',String(selected.has(p)));if(selected.has(p))b.style.borderColor='#ffef45';}
   controls.append(count);
   if(!r){button('REVEAL EVENT',()=>{if(selected.size<2||selected.size>15)return alert('Select 2–15 players');send('begin',{players:[...selected]});},controls);return;}
   const valid=selected.size>=2&&selected.size<=15;
   if(valid)getEligibility();else clearEligibility();
   const ready=valid&&eligibility?.key===eligibilityKey()&&eligibility.status==='ready';
   const choices=ready?eligibility.choices:[];
   const launch=(mode,event_id)=>{
    if(busy||!operator||!replayMenu||eligibility?.key!==eligibilityKey()||eligibility.status!=='ready'||!choices.length)return;
    if(mode==='same'&&!eligibility.same)return;
    if(mode==='choose'&&!choices.some(c=>c.id===event_id))return;
    if(confirm('Start a bonus round? It does not count as an official victory.'))send('replay',{mode,event_id,players:[...selected]});
   };
   if(!valid)controls.append(el('p','Select 2–15 players.'));
   else if(eligibility?.status==='error'){
    controls.append(el('p','Event choices temporarily unavailable.'));
    button('RETRY EVENT CHOICES',()=>{clearEligibility();render(true);},controls);
   }else if(!ready)controls.append(el('p','Checking available events…'));
   else if(!choices.length)controls.append(el('p','No eligible events for this attendance.'));
   if(ready&&eligibility.same)button('SAME EVENT — NEW GAMES',()=>launch('same'),controls);
   if(ready&&choices.length){
    const pick=el('select');pick.setAttribute('aria-label','Choose bonus event');pick.style.cssText='max-width:100%;width:100%;min-height:44px;margin:4px 0';pick.disabled=busy;
    for(const e of choices){const o=el('option',e.label);o.value=e.id;pick.append(o);}pick.value=chosenEvent||choices[0].id;pick.onchange=()=>{chosenEvent=pick.value;};controls.append(pick);
    button('CHOOSE EVENT',()=>launch('choose',pick.value),controls);
    button('RANDOM EVENT',()=>launch('random'),controls);
   }
   button('BACK',()=>{replayMenu=false;selected.clear();clearEligibility();render(true);},controls);return;
  }
  const opts=winnerOptions(r);
  controls.append(el('p',r.status==='completed'?'Correct the result if needed:':'Who won?'));
  for(const [id,label] of opts)button(label,()=>{if(confirm((r.status==='completed'?'Correct winner to ':'Declare winner: ')+label+'?'))send(rounds.length?(r.status==='completed'?'bonus_correct':'bonus_finish'):(r.status==='completed'?'correct':'finish'),{winner:id});},controls);
  if(r.status==='completed'&&!official.replay_closed){controls.append(el('h3','🥊 PLAY AGAIN?'));button('PLAY AGAIN',()=>{selected=new Set(r.participants);clearEligibility();replayMenu=true;render(true);},controls);button('END FIGHT CLUB',()=>{if(confirm('End Fight Club for tonight?'))send('end_night',{});},controls);}
  if(rounds.length){controls.append(el('p','Correct official opening winner if needed:'));const officialOpts=winnerOptions(official);for(const [id,label] of officialOpts)button(label,()=>{if(confirm('Correct official winner to '+label+'?'))send('correct',{winner:id});},controls);}
  if(official.replay_closed)controls.append(el('p','Fight Club has ended for tonight.'));
 }
 setInterval(refresh,10000);window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});refresh();
})();