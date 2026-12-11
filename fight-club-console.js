(()=> {
 const workflow='https://github.com/g1lgamesh20/big-daddys-arcade/actions/workflows/thursday-challenge.yml';
 const get=path=>fetch(path+'?t='+Date.now(),{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Unable to load '+path);return r.json()});
 const node=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e};
 window.arcadeFightClubConsole=async button=>{
  const host=button.parentElement.querySelector('.fight-club-operator-console');host.replaceChildren(node('p','Loading…'));
  try{
   const [feed,legends]=await Promise.all([get('thursday-challenge.json'),get('legends.json')]);
   host.replaceChildren();
   if(feed.event!=='fight_club'){host.append(node('p','Fight Club is not open this week.'));return;}
   const record=feed.fight_club||{};
   const send=(label,value,field)=>{
    const b=node('button',label);b.type='button';b.onclick=async()=>{
     try{await navigator.clipboard.writeText(value);}catch{prompt('Copy this value',value);}
     alert('Paste the copied value into '+field+' in Run workflow, then run it. Refresh this console after publication.');
     window.open(workflow,'_blank','noopener');
    };host.append(b);
   };
   if(!record.participants){
    host.append(node('h3','WHO IS IN ATTENDANCE?'));
    const grid=node('div');grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(72px,1fr));gap:8px';
    const selected=new Set();
    for(const p of legends.standings.map(x=>x.player).sort()){
     const b=node('button');b.type='button';b.style.cssText='padding:6px;background:#251022;color:white;border:2px solid #555;border-radius:8px';
     const img=node('img');img.src='player-portraits/'+encodeURIComponent(p)+'.png';img.alt='';img.loading='lazy';img.onerror=()=>img.remove();img.style.cssText='width:52px;height:52px;object-fit:contain;image-rendering:pixelated';b.append(img,node('div',p));b.setAttribute('aria-pressed','false');
     b.onclick=()=>{selected.has(p)?selected.delete(p):selected.add(p);b.setAttribute('aria-pressed',String(selected.has(p)));b.style.borderColor=selected.has(p)?'#ff54ac':'#555';count.textContent=selected.size+' selected';};
     grid.append(b);
    }
    const count=node('p','0 selected');host.append(grid,count);
    const reveal=node('button','REVEAL EVENT');reveal.type='button';reveal.onclick=async()=>{if(selected.size<2||selected.size>15){alert('Select 2–15 players');return;}const value=[...selected].join(',');try{await navigator.clipboard.writeText(value)}catch{prompt('Copy roster',value)}alert('Paste into fight_club_players in Run workflow, then run it.');window.open(workflow,'_blank','noopener')};host.append(reveal);return;
   }
   host.append(node('h3',record.event_name),node('p',(record.games||[]).map(g=>g.name).join(' • ')));
   if(record.teams?.length)for(const team of record.teams)host.append(node('p',team.id.toUpperCase()+': '+team.players.join(' → ')));
   else host.append(node('p','Playing order: '+record.order.join(' → ')));
   if(record.bracket)host.append(node('p','Opening matchups: '+record.bracket.map(x=>x.join(' vs ')).join(' | ')));
   if(record.boss)host.append(node('p','Boss: '+record.boss+(record.boss_hp?' • '+record.boss_hp+' HP • 3 shared lives':'')));
   if(record.status==='completed'){host.append(node('h3','WINNER: '+record.winners.join(', ')));return;}
   host.append(node('h3','WHO WON?'));
   const options=record.teams?.length?record.teams.map(t=>[t.id,t.players.join(' / ')]):record.event_id==='boss_raid'?[['boss','Boss — '+record.boss],['challengers','Challengers']]:record.participants.map(p=>[p,p]);
   for(const [id,label] of options)send(label,id,'fight_club_winner');
  }catch(e){host.replaceChildren(node('p',e.message))}
 };
})();
