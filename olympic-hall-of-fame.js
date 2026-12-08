/* Read-only Olympic history. No score submissions, trophy issuance, or notifications. */
(function(root){
'use strict';
const medals=['🥇','🥈','🥉'];
const portraits=new Set('DON SPC VJG POD DAY GPS FO KAK RDG BGR MAB RPS SMS LEY BOB'.split(' '));
function name(id){return ({'historical:jon':'Jon','historical:todd':'Todd'})[id]||id;}
function validate(packet){
  if(packet?.schema_version!==1||!Array.isArray(packet.events)||!packet.events.length)throw Error('Olympic archive unavailable');
  const seen=new Set();
  for(const e of packet.events){
    if(!Number.isInteger(e.year)||seen.has(e.year)||!Array.isArray(e.games)||e.games.length!==5||!Array.isArray(e.participants)||e.participants.length<3)throw Error('Invalid Olympic edition');
    seen.add(e.year);
    const ids=new Set(),places=new Set();
    for(const p of e.participants){
      if(typeof p.player!=='string'||!p.player||ids.has(p.player)||!Number.isInteger(p.place)||p.place<1||p.place>e.participants.length||places.has(p.place)||!Array.isArray(p.scores)||p.scores.length!==5||!Array.isArray(p.ranks)||p.ranks.length!==5)throw Error('Invalid Olympic result');
      ids.add(p.player);places.add(p.place);
    }
  }
  return [...packet.events].sort((a,b)=>b.year-a.year);
}
function standings(events){
  const stats=new Map();
  for(const e of events)for(const p of e.participants){
    if(!stats.has(p.player))stats.set(p.player,{player:p.player,gold:0,silver:0,bronze:0,appearances:0,wins:0,podiums:0});
    const v=stats.get(p.player);v.appearances++;v.wins+=p.ranks.filter(r=>r===1).length;
    if(p.place<=3){v[['gold','silver','bronze'][p.place-1]]++;v.podiums++;}
  }
  return [...stats.values()].sort((a,b)=>b.gold-a.gold||b.silver-a.silver||b.bronze-a.bronze||b.appearances-a.appearances||a.player.localeCompare(b.player));
}
// Raw average (spreadsheet column R): annual placement points / appearances.
// First place earns the number of entrants; last place earns one point.
function placementAverages(events){
  const stats=new Map();
  for(const e of events)for(const p of e.participants){
    if(!stats.has(p.player))stats.set(p.player,{player:p.player,points:0,appearances:0});
    const v=stats.get(p.player);v.points+=e.participants.length-p.place+1;v.appearances++;
  }
  return [...stats.values()].map(p=>({...p,average:p.points/p.appearances})).sort((a,b)=>b.average-a.average||a.player.localeCompare(b.player));
}
const model={validate,standings,name,placementAverages};
if(typeof module!=='undefined'&&module.exports)module.exports=model;
if(!root.document)return;
const doc=root.document,launch=doc.getElementById('olympic-hof-open'),dialog=doc.getElementById('olympic-hof-dialog');
if(!launch||!dialog)return;
let events=[],selectedYear=null,selectedGame=-1,view='annual',request=null;
const body=dialog.querySelector('.oh-body'),status=dialog.querySelector('.oh-status'),tabs=[...dialog.querySelectorAll('[data-oh-view]')],yearSelect=dialog.querySelector('.oh-year');
function el(tag,cls,text){const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
function table(headers,rows){
  const t=el('table','oh-table'),head=el('thead'),hr=el('tr');
  for(const x of headers){const th=el('th','',x);th.scope='col';hr.append(th);}
  head.append(hr);t.append(head);
  const b=el('tbody');for(const row of rows){const tr=el('tr');for(const v of row){const td=el('td');if(v instanceof root.Node)td.append(v);else td.textContent=v;tr.append(td);}b.append(tr);}t.append(b);
  const wrap=el('div','oh-table-wrap');wrap.append(t);return wrap;
}
function portrait(id){if(!portraits.has(id))return null;const img=el('img','oh-portrait');img.src='player-portraits/'+id+'.png';img.alt='';img.loading='lazy';img.addEventListener('error',()=>img.remove());return img;}
function playerCell(id){const n=el('span','oh-player');const img=portrait(id);if(img)n.append(img);n.append(el('strong','',name(id)));return n;}
function heading(title,note){body.append(el('h3','oh-section-title',title));if(note)body.append(el('p','oh-note',note));}
function fmt(n){return typeof n==='number'?n.toLocaleString('en-US'):'—';}
function annual(){
  const e=events.find(r=>r.year===selectedYear);if(!e)return;
  heading(e.year+' ARCADE OLYMPICS',e.participants.length+' Olympians • 5 events'+(e.date?' • '+e.date:''));
  const podium=el('div','oh-podium');
  for(const place of [2,1,3]){
    const p=e.participants.find(x=>x.place===place),card=el('div','oh-podium-card oh-place-'+place);
    const img=portrait(p.player);if(img)card.append(img);
    card.append(el('span','oh-medal',medals[place-1]),el('strong','oh-podium-name',name(p.player)),el('span','oh-podium-label',['GOLD','SILVER','BRONZE'][place-1]),el('span','oh-podium-step',String(place)));podium.append(card);
  }
  body.append(podium);
  heading('FINAL STANDINGS','Official recorded final places include tiebreakers.');
  const rows=[...e.participants].sort((a,b)=>a.place-b.place);
  body.append(table(['Place','Player','Rank points'],rows.map(p=>[(medals[p.place-1]||'')+' '+p.place,playerCell(p.player),fmt(p.ranks.reduce((a,b)=>a+b,0))])));
  if(e.sudden_death_winners?.length)body.append(el('p','oh-note','⚡ Recorded sudden-death winners: '+e.sudden_death_winners.map(name).join(', ')));
  heading('THE FIVE EVENTS','Select a game to see every recorded score and placement.');
  const games=el('div','oh-games');
  e.games.forEach((game,i)=>{
    const winners=rows.filter(p=>p.ranks[i]===1).map(p=>name(p.player));
    const button=el('button','oh-game');button.type='button';button.setAttribute('aria-pressed',String(selectedGame===i));button.append(el('strong','',String(i+1)+'. '+game),el('span','','🏆 '+(winners.join(' / ')||'Not recorded')));button.addEventListener('click',()=>{selectedGame=selectedGame===i?-1:i;render();body.querySelectorAll('.oh-game')[i]?.focus();});games.append(button);
  });body.append(games);
  if(selectedGame>=0){
    const i=selectedGame;heading(e.games[i].toUpperCase()+' • RESULTS');
    body.append(table(['Rank','Player','Score'],[...rows].sort((a,b)=>a.ranks[i]-b.ranks[i]||a.place-b.place).map(p=>[p.ranks[i],playerCell(p.player),fmt(p.scores[i])])));
  }
}
function career(){
  const rows=standings(events);
  heading('ALL-TIME MEDAL TABLE','Ranked by gold, then silver, then bronze. Includes historical Olympians.');
  let rank=0,previous=null;
  const medalRows=rows.filter(x=>x.podiums>0).map((p,i)=>{const key=[p.gold,p.silver,p.bronze].join(':');if(key!==previous)rank=i+1;previous=key;return [rank,playerCell(p.player),p.gold,p.silver,p.bronze,p.podiums];});
  body.append(table(['#','Player','🥇','🥈','🥉','Total'],medalRows));
  heading('CAREER STATISTICS','All recorded participants, including players without medals.');
  body.append(table(['Player','Olympics','Event wins','Podiums'],[...rows].sort((a,b)=>b.appearances-a.appearances||b.wins-a.wins||a.player.localeCompare(b.player)).map(p=>[playerCell(p.player),p.appearances,p.wins,p.podiums])));
  heading('AVERAGE PLACEMENT POINTS','Raw average • First place earns one point per entrant; last place earns one point. Annual points divided by Olympics attended. Higher is better.');
  let avgRank=0,previousAverage=null;
  body.append(table(['#','Player','Raw avg.'],placementAverages(events).map((p,i)=>{if(p.average!==previousAverage)avgRank=i+1;previousAverage=p.average;return [avgRank,playerCell(p.player),p.average.toFixed(3)];})));
}
function render(){
  body.replaceChildren();for(const t of tabs)t.setAttribute('aria-pressed',String(t.dataset.ohView===view));
  yearSelect.hidden=view!=='annual';
  if(!events.length)return;
  if(view==='annual')annual();else career();
}
async function load(){
  if(request)return request;
  status.textContent='Loading Olympic history…';
  request=(async()=>{try{
    const response=await fetch('./arcade-olympics-history.json',{cache:'no-store'});if(!response.ok)throw Error('Archive unavailable');
    events=validate(await response.json());
    if(!events.some(e=>e.year===selectedYear))selectedYear=events[0].year;
    yearSelect.replaceChildren();for(const e of events){const o=el('option','',String(e.year));o.value=String(e.year);yearSelect.append(o);}yearSelect.value=String(selectedYear);
    status.textContent=events.length+' EDITIONS • '+events.reduce((n,e)=>n+e.games.length,0)+' EVENTS • EST. '+events[events.length-1].year;
    render();
  }catch(_){status.textContent='Olympic history unavailable. Close and reopen to retry.';}finally{request=null;}})();
  return request;
}
launch.addEventListener('click',()=>{if(!dialog.open){dialog.showModal();dialog.querySelector('.oh-close').focus();}load();});
dialog.querySelector('.oh-close').addEventListener('click',()=>dialog.close());
dialog.addEventListener('close',()=>launch.focus());
dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
for(const tab of tabs)tab.addEventListener('click',()=>{view=tab.dataset.ohView;render();});
yearSelect.addEventListener('change',()=>{selectedYear=Number(yearSelect.value);selectedGame=-1;render();});
})(typeof window==='undefined'?globalThis:window);
