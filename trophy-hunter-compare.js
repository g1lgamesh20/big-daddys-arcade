/* Trophy Hunters comparison — read-only, same countable verified snapshot as ranks. */
(function(root){
'use strict';
const normalize=value=>typeof value==='string'?value.trim().toUpperCase():'';
const validHandle=value=>/^[A-Z0-9 ]{1,24}$/.test(value);
const pointsApi=typeof module!=='undefined'&&module.exports?require('./trophy-points.js'):root.arcadeTrophyPoints;
const trophyKey=pointsApi.trophyKey;
function compareTrophies(rows,left,right,catalog={},countable=rows=>rows,rankingMode='legacy',year=pointsApi.seasonYear()){
 const a=normalize(left),b=normalize(right);
 if(!validHandle(a)||!validHandle(b)||a===b)return null;
 const counts=new Map([[a,new Map()],[b,new Map()]]);
 for(const row of pointsApi.eligibleAwards(Array.isArray(rows)?rows:[],catalog,countable,rankingMode,year)){
  const p=normalize(row.player);if(!counts.has(p))continue;
  const key=trophyKey(row,catalog),map=counts.get(p),entry=map.get(key);
  if(entry){entry.count++;continue;}
  const meta=Object.hasOwn(catalog,key)?catalog[key]:null;
  const label=typeof meta?.name==='string'?meta.name:typeof row.name==='string'&&row.name.trim()?row.name.trim():'Verified trophy';
  map.set(key,{key,name:label,emoji:typeof meta?.emoji==='string'?meta.emoji:'🏆',rarity:typeof meta?.rarity==='string'?meta.rarity:'',value:rankingMode==='classic'?1:pointsApi.valueForKey(key,catalog),count:1});
 }
 const l=counts.get(a),r=counts.get(b),onlyLeft=[],shared=[],onlyRight=[];
 for(const key of new Set([...l.keys(),...r.keys()])){
  const x=l.get(key),y=r.get(key),row={...(x||y),leftCount:x?.count||0,rightCount:y?.count||0};
  delete row.count;
  row.leftPoints=row.leftCount*row.value;row.rightPoints=row.rightCount*row.value;
  (x&&y?shared:x?onlyLeft:onlyRight).push(row);
 }
 const sort=items=>items.sort((x,y)=>x.name.localeCompare(y.name,undefined,{sensitivity:'base'})||x.key.localeCompare(y.key));
 const total=m=>[...m.values()].reduce((sum,t)=>sum+t.count,0);
 const points=m=>[...m.values()].reduce((sum,t)=>sum+t.count*t.value,0);
 return {left:a,right:b,leftTypes:l.size,rightTypes:r.size,leftTotal:total(l),rightTotal:total(r),leftPoints:points(l),rightPoints:points(r),
  onlyLeft:sort(onlyLeft),shared:sort(shared),onlyRight:sort(onlyRight)};
}
// Public metadata only. The comparison must not surface operator-only secret goals.
function trophyDetails(key,catalog={}){
 const meta=Object.hasOwn(catalog,key)?catalog[key]:null;
 const secret=meta?.secret===true||key.startsWith('secret_')||key==='easter_egg'||key==='never_give_up';
 if(secret){
  // Never Give Up's catalog description is its exact hidden goal; keep that
  // concealed here. Easter Egg's public quote stays unchanged.
  const flavor=key==='never_give_up'?'A mystery trophy.':typeof meta?.description==='string'?meta.description:'A mystery trophy.';
  return {heading:'Secret Trophy',description:flavor,note:'The exact unlock condition is intentionally hidden.'};
 }
 if(!meta||typeof meta.description!=='string'||!meta.description.trim())
  return {heading:'Trophy Details',description:'Verified trophy. Its unlock requirements are not currently available in the catalog.',note:''};
 return {heading:meta.legacy?'How it was earned':'How to earn it',description:meta.description,
  note:typeof meta.note==='string'?meta.note:''};
}
function mount({button,rankView,panel,dialog,readRoster,document:doc=root.document}){
 if(!button||!rankView||!panel||!dialog)return null;
 const left=panel.querySelector('#trophy-compare-left'),right=panel.querySelector('#trophy-compare-right'),
  swap=panel.querySelector('#trophy-compare-swap'),results=panel.querySelector('#trophy-compare-results'),
  filters=panel.querySelector('#trophy-compare-filters'),status=panel.querySelector('#trophy-compare-status'),summary=panel.querySelector('#trophy-compare-summary');
 if(!left||!right||!swap||!results||!filters||!status||!summary)return null;
 const portraits=new Set(['DON','SPC','VJG','POD','DAY','GPS','FO','KAK','RDG','BGR','MAB','RPS','SMS','LEY','BOB']);
 let awards=[],ranked=[],roster=[],selectedLeft='',selectedRight='',rankingMode='legacy',seasonYear=pointsApi.seasonYear(),mode='all',ready=false,stale=false,active=false,rosterPending=false,rosterRead=false,optionsKey='';
 const expanded=new Set();
 const el=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 function verifiedPlayer(){const detail=root.__arcadeVerifiedPlayerPass;
  const p=normalize(detail?.player);return detail?.source==='verified_session_restore'&&validHandle(p)?p:'';}
 function people(){
  return [...new Set([...ranked,...roster,verifiedPlayer()].map(normalize).filter(validHandle))].sort();
 }
 function updateChoices(){
  const names=people(),key=names.join('|');
  if(!names.includes(selectedLeft))selectedLeft=names.includes(verifiedPlayer())?verifiedPlayer():ranked.find(x=>names.includes(x))||names[0]||'';
  if(!names.includes(selectedRight)||selectedRight===selectedLeft)
   selectedRight=ranked.find(x=>x!==selectedLeft&&names.includes(x))||names.find(x=>x!==selectedLeft)||'';
  if(optionsKey!==key){
   for(const select of [left,right]){
    select.replaceChildren();
    if(!names.length){const option=el('option','','No players available');option.value='';select.append(option);}
    for(const p of names){const option=el('option','',p);option.value=p;select.append(option);}
   }
   optionsKey=key;
  }
  left.value=selectedLeft;right.value=selectedRight;
  for(const opt of left.options)opt.disabled=opt.value===selectedRight;
  for(const opt of right.options)opt.disabled=opt.value===selectedLeft;
  left.disabled=right.disabled=swap.disabled=names.length<2;
 }
 function scoreText(n){return n.toLocaleString('en-US')+(rankingMode==='classic'?' TROPHIES':' PTS');}
 function makeProfile(player,types,total,points,side){
  const card=el('div','trophy-compare-profile trophy-compare-'+side);
  if(portraits.has(player)){
   const img=el('img','trophy-compare-portrait');img.src='player-portraits/'+player+'.png';img.alt='';img.loading='lazy';img.decoding='async';
   img.addEventListener('error',()=>img.remove());card.append(img);
  }
  const span=el('div','trophy-compare-profile-text');
  span.append(el('strong','',player),el('span','trophy-compare-profile-points',scoreText(points)),el('span','',types+' trophy '+(types===1?'type':'types')),el('small','',total+' verified '+(total===1?'award':'awards')));
  card.append(span);return card;
 }
 function makeList(label,items,kind,result){
  const section=el('section','trophy-compare-list trophy-compare-'+kind);
  const heading=el('h3','',label+' ('+items.length+')');section.append(heading);
  const lp=items.reduce((sum,t)=>sum+t.leftPoints,0),rp=items.reduce((sum,t)=>sum+t.rightPoints,0);
  section.append(el('p','trophy-compare-group-points',kind==='shared'?result.left+' '+scoreText(lp)+' · '+result.right+' '+scoreText(rp):scoreText(kind==='left'?lp:rp)));

  if(!items.length){section.append(el('p','trophy-compare-empty','No trophies in this group.'));return section;}
  const list=el('ul','trophy-compare-items');
  for(const trophy of items){
   const li=el('li','trophy-compare-item');
   const toggle=el('button','trophy-compare-item-toggle');
   toggle.type='button';toggle.dataset.trophyKey=trophy.key;
   const glyph=el('span','trophy-compare-glyph',trophy.emoji);glyph.setAttribute('aria-hidden','true');
   const main=el('div','trophy-compare-item-text');
   main.append(el('strong','',trophy.name));
   if(trophy.rarity)main.append(el('span','trophy-compare-rarity',trophy.rarity+(rankingMode==='classic'?'':' · '+trophy.value+' PTS EACH')));
   const tally=kind==='shared'?(result.left+' ×'+trophy.leftCount+' · '+result.right+' ×'+trophy.rightCount):
    (kind==='left'?trophy.leftCount:trophy.rightCount)>1?'×'+(kind==='left'?trophy.leftCount:trophy.rightCount)+' earned':'';
   if(tally)main.append(el('small','trophy-compare-count',tally));
   const pointTotal=kind==='shared'?result.left+' '+scoreText(trophy.leftPoints)+' · '+result.right+' '+scoreText(trophy.rightPoints):scoreText(kind==='left'?trophy.leftPoints:trophy.rightPoints)+' TOTAL';
   if(kind==='shared'||trophy.leftCount+trophy.rightCount>1)main.append(el('small','trophy-compare-tally-points',pointTotal));
   const chevron=el('span','trophy-compare-chevron','⌄');chevron.setAttribute('aria-hidden','true');
   const details=el('div','trophy-compare-item-details');
   details.id='trophy-compare-detail-'+encodeURIComponent(trophy.key);
   toggle.setAttribute('aria-controls',details.id);
   toggle.append(glyph,main,chevron);
   function update(){
    const isOpen=expanded.has(trophy.key);
    toggle.setAttribute('aria-expanded',String(isOpen));details.hidden=!isOpen;
    if(isOpen&&!details.dataset.built){
     const info=trophyDetails(trophy.key,root.arcadePublicAchievementCatalog||{});
     details.append(el('strong','trophy-compare-detail-heading',info.heading),el('p','trophy-compare-detail-copy',info.description));
     if(info.note)details.append(el('p','trophy-compare-detail-note',info.note));
     details.dataset.built='true';
    }
   }
   toggle.addEventListener('click',()=>{if(expanded.has(trophy.key))expanded.delete(trophy.key);else expanded.add(trophy.key);update();});
   update();
   li.append(toggle,details);list.append(li);
  }
  section.append(list);return section;
 }
 function draw(){
  if(!active)return;
  updateChoices();
  const label=rankingMode==='season'?seasonYear+' Season':pointsApi.MODES[rankingMode];
  status.textContent=label+' · '+(stale?'Last verified snapshot • Live refresh unavailable.':rankingMode==='competitive'?'Olympic trophies excluded from this comparison.':rankingMode==='classic'?'Verified trophy count, regardless of value.':rankingMode==='season'?'Trophies earned in this calendar year, including Olympics.':'All verified lifetime trophies, including Olympics.');
  const focusedFilter=filters.contains(doc.activeElement)?doc.activeElement.dataset.filter:null;
  const focusedTrophy=results.contains(doc.activeElement)?doc.activeElement.dataset.trophyKey:null;
  results.replaceChildren();filters.replaceChildren();summary.replaceChildren();
  const result=ready?compareTrophies(awards,selectedLeft,selectedRight,root.arcadePublicAchievementCatalog||{},root.arcadeCountableAwards,rankingMode,seasonYear):null;
  if(!result){results.append(el('p','trophy-compare-empty',ready?'Select two different players.':'Loading verified trophies…'));return;}
  const vs=el('div','trophy-compare-versus');
  vs.append(makeProfile(result.left,result.leftTypes,result.leftTotal,result.leftPoints,'left'),el('span','trophy-compare-vs','VS'),makeProfile(result.right,result.rightTypes,result.rightTotal,result.rightPoints,'right'));
  summary.append(vs);
  const groups=[['left',result.left+' only',result.onlyLeft],['shared','Shared',result.shared],['right',result.right+' only',result.onlyRight]];
  for(const [key,label,count] of [['all','All',null],...groups.map(([k,l,items])=>[k,l,items.length])]){
   const control=el('button','trophy-compare-filter'+(mode===key?' is-active':''),label+(count===null?'':' · '+count));
   control.type='button';control.dataset.filter=key;control.setAttribute('aria-pressed',String(mode===key));
   control.addEventListener('click',()=>{mode=key;draw();filters.querySelector('[aria-pressed="true"]')?.focus();});
   filters.append(control);
  }
  const grid=el('div','trophy-compare-groups'+(mode==='all'?'':' trophy-compare-one'));
  for(const [key,label,items] of groups)if(mode==='all'||mode===key)grid.append(makeList(label,items,key,result));
  results.append(grid);
  if(focusedFilter)Array.from(filters.children).find(x=>x.dataset.filter===focusedFilter)?.focus();
  if(focusedTrophy)Array.from(results.querySelectorAll('.trophy-compare-item-toggle')).find(x=>x.dataset.trophyKey===focusedTrophy)?.focus();
 }
 async function fetchRoster(){
  if(rosterPending||rosterRead||typeof readRoster!=='function')return;
  rosterPending=true;
  try{const rows=await readRoster();if(Array.isArray(rows)){roster=rows.map(normalize).filter(validHandle);rosterRead=true;draw();}}catch{}finally{rosterPending=false;}
 }
 function open(){
  if(!ready)return;
  active=true;panel.hidden=false;rankView.hidden=true;button.textContent='← BACK TO RANKINGS';button.setAttribute('aria-expanded','true');
  draw();void fetchRoster();left.focus();
 }
 function close(restoreFocus=true){
  active=false;panel.hidden=true;rankView.hidden=false;button.textContent='⚔️ COMPARE TROPHIES';button.setAttribute('aria-expanded','false');
  expanded.clear();
  if(restoreFocus)button.focus();
 }
 button.addEventListener('click',()=>active?close():open());
 function change(){selectedLeft=left.value;selectedRight=right.value;mode='all';expanded.clear();draw();}
 left.addEventListener('change',change);right.addEventListener('change',change);
 swap.addEventListener('click',()=>{[selectedLeft,selectedRight]=[selectedRight,selectedLeft];mode='all';draw();});
 return {setSnapshot(rows,ranking){awards=Array.isArray(rows)?rows:[];ranked=ranking.map(x=>normalize(x.player)).filter(validHandle);ready=true;stale=false;button.disabled=false;draw();},
 setRankingMode(next,year=pointsApi.seasonYear()){pointsApi.metricFor(next,year);if(rankingMode===next&&seasonYear===year)return;rankingMode=next;seasonYear=year;expanded.clear();draw();},
 markStale(){if(ready){stale=true;draw();}},close};
}
const api={compareTrophies,trophyKey,trophyDetails,mount};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.arcadeTrophyHunterCompare=api;
})(typeof window==='undefined'?globalThis:window);
