import {playDuelSound} from "./duel-sounds.js?v=outcomes-20261209";
/* Visual-only Duel Arena. All results come from existing verified projections. */
const PORTRAITS=new Set('DON SPC VJG POD DAY GPS FO KAK RDG BGR MAB RPS SMS LEY BOB'.split(' '));
const BADGES={chicken:'🐔 Chicken',ghost:'👻 Ghost',gladiator:'⚔️ Gladiator',warrior:'🛡️ Valiant Warrior',valiant_warrior:'🛡️ Valiant Warrior'};
const handle=v=>String(v||'').trim().toUpperCase();
const score=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))?Number(v).toLocaleString('en-US'):'—';
const validScore=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v));
export function duelResultBorder(model){
 const mode=model.mode||'compose';
 if(mode==='pending'||mode==='accepted')return 'purple';
 if(mode!=='completed')return 'neutral';
 const w=handle(model.winner);
 if(w&&w===handle(model.challenger))return 'red';
 if(w&&w===handle(model.opponent))return 'blue';
 if(!w&&model.resolution==='played')return 'yellow';
 return 'neutral';
}
export function fatalityLoser(model){
 if(model.mode!=='completed'||model.resolution!=='played')return null;
 const a=Number(model.challengerScore),b=Number(model.opponentScore),w=handle(model.winner);
 if(!validScore(model.challengerScore)||!validScore(model.opponentScore)||a<=0||b<=0)return null;
 if(w&&w===handle(model.challenger)&&a>=5*b)return 'defender';
 if(w&&w===handle(model.opponent)&&b>=5*a)return 'challenger';
 return null;
}
export function outcomeEffects(model){
 if(model.mode==='declined')return {defender:'chicken'};
 if(model.mode!=='completed')return {};
 switch(model.resolution){
  case 'challenger_no_show':return {challenger:'ghost'};
  case 'opponent_no_show':return {defender:'ghost'};
  case 'double_no_show':return {challenger:'ghost',defender:'ghost'};
  default:return {};
 }
}
export function outcomeSound(model){
 if(model.mode==='declined')return 'decline';
 if(Object.values(outcomeEffects(model)).includes('ghost'))return 'ghost';
 if(model.mode==='completed'&&model.winner)return fatalityLoser(model)?'fatality':'victory';
 return null;
}
let latestCatalog;
function gameCatalog(){
 return latestCatalog ||= fetch('./legends.json',{cache:'no-store'}).then(r=>r.ok?r.json():{}).then(data=>{
   const map=new Map();for(const g of data.champions||[]){const key=String(g.game||'').trim().toLowerCase();if(!key||!g.game_id)continue;const id=String(g.game_id);if(map.has(key)&&map.get(key)!==id)map.set(key,null);else if(!map.has(key))map.set(key,id);}return map;
 }).catch(()=>new Map());
}
function logoFor(slot,id,name){
 slot.replaceChildren();window.arcadeShowGameMarquee?.(slot,null,"");if(!name){slot._arenaToken=null;return;}
 const token=Symbol();slot._arenaToken=token;
 const show=gid=>{if(slot._arenaToken===token&&gid)window.arcadeShowGameMarquee?.(slot,gid,name,'duel-arena-marquee');};
 if(id)show(id);else void gameCatalog().then(m=>show(m.get(name.trim().toLowerCase())));
}
function element(doc,tag,cls,text){const el=doc.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;}
export function makeDuelArena(doc=document){
 const root=element(doc,'section','duel-arena');
 root.setAttribute('aria-label','Duel matchup');
 const title=element(doc,'h3','duel-arena-status','SELECT YOUR RIVAL');
 const stage=element(doc,'div','duel-arena-stage');
 function side(role){
  const box=element(doc,'div','duel-fighter duel-fighter-'+role);
  const frame=element(doc,'div','duel-fighter-frame');
  const placeholder=element(doc,'span','duel-fighter-placeholder','?');
  placeholder.setAttribute('aria-hidden','true');
  const img=element(doc,'img','duel-fighter-image');img.hidden=true;img.decoding='async';
  img.addEventListener('error',()=>{img.hidden=true;placeholder.hidden=false;});
  const fatality=element(doc,'span','duel-fatality-stamp','FATALITY');fatality.hidden=true;
  const effect=element(doc,'span','duel-outcome-effect');effect.hidden=true;
  const symbol=element(doc,'span','duel-outcome-symbol');
  const stamp=element(doc,'span','duel-outcome-stamp');
  const feathers=element(doc,'span','duel-outcome-feathers','🪶  🪶  🪶');feathers.setAttribute('aria-hidden','true');
  effect.append(symbol,stamp,feathers);
  frame.append(placeholder,img,fatality,effect);
  const name=element(doc,'strong','duel-fighter-name','—');
  const roleLabel=element(doc,'span','duel-fighter-role',role==='challenger'?'CHALLENGER':'DEFENDER');
  const badge=element(doc,'span','duel-fighter-badge');badge.hidden=true;
  const value=element(doc,'strong','duel-fighter-value');value.hidden=true;
  const valueLabel=element(doc,'span','duel-fighter-value-label');valueLabel.hidden=true;
  const starting=element(doc,'span','duel-starting-best');starting.hidden=true;
  const standing=element(doc,'span','duel-live-standing');standing.hidden=true;
  const slogan=element(doc,'p','duel-fighter-slogan');slogan.hidden=true;
  box.append(frame,name,roleLabel,badge,value,valueLabel,starting,standing,slogan);
  return {box,frame,img,placeholder,name,badge,value,valueLabel,starting,standing,fatality,slogan,effect,symbol,stamp};
 }
 const a=side('challenger'),b=side('defender');
 const vs=element(doc,'div','duel-arena-vs','VS');vs.setAttribute('aria-hidden','true');
 stage.append(a.box,vs,b.box);
 const game=element(doc,'div','duel-arena-game');
 const label=element(doc,'span','duel-arena-kicker','THE BATTLEGROUND');
 const logo=element(doc,'div','duel-arena-logo');
 const gameName=element(doc,'strong','duel-arena-game-name','SELECT A GAME');
 game.append(label,logo,gameName);
 const detail=element(doc,'p','duel-arena-detail');detail.hidden=true;
 root.append(title,stage,game,detail);
 function paint(side,name,value,valueLabel,badge,winner,loser){
  name=handle(name);side.name.textContent=name||'—';
  if(side.img.dataset.handle!==name){side.img.dataset.handle=name;side.img.hidden=!PORTRAITS.has(name);side.placeholder.hidden=PORTRAITS.has(name);side.img.alt=name?'Pixel portrait of '+name:'';if(PORTRAITS.has(name))side.img.src='./player-portraits/'+name+'.png';else side.img.removeAttribute('src');}
  side.badge.textContent=BADGES[badge]||'';side.badge.hidden=!side.badge.textContent;
  side.value.textContent=score(value);side.value.hidden=!valueLabel;side.valueLabel.textContent=valueLabel||'';side.valueLabel.hidden=!valueLabel;
  side.box.classList.toggle('duel-winner',winner);side.box.classList.toggle('duel-loser',loser);
 }
 let previousGame='';
 function update(model={}){
  const aName=handle(model.challenger),bName=handle(model.opponent),winner=handle(model.winner);
  const mode=model.mode||'compose';
  const captions={compose:'SELECT YOUR RIVAL',pending:'CHALLENGE ISSUED',accepted:'BATTLE IN PROGRESS',completed:winner?'VICTORY!':model.resolution==='played'?'DRAW!':'DUEL COMPLETE',declined:'CHICKEN OUT!',closed:'DUEL CLOSED'};
  root.dataset.mode=mode;root.dataset.resultBorder=duelResultBorder(model);root.dataset.resolution=model.resolution||"";title.textContent=captions[mode]||'THE DUEL ARENA';
  let labelA='',labelB='',valueA,valueB;
  if(mode==='completed'){labelA=validScore(model.challengerScore)?'VERIFIED SCORE':'NO VERIFIED SCORE';labelB=validScore(model.opponentScore)?'VERIFIED SCORE':'NO VERIFIED SCORE';valueA=model.challengerScore;valueB=model.opponentScore;}
  // Active Duel score values are intentionally never rendered.
  else if(mode==='pending'){labelA='LOCKED STARTING BEST';labelB='LOCKED STARTING BEST';valueA=model.challengerBest;valueB=model.opponentBest;}
  paint(a,aName,valueA,labelA,model.challengerBadge,!!winner&&winner===aName,!!winner&&winner===bName);
  paint(b,bName,valueB,labelB,model.opponentBadge,!!winner&&winner===bName,!!winner&&winner===aName);
  for(const [side,quote] of [[a,model.challengerSlogan],[b,model.opponentSlogan]]){
   const line=mode==='completed'&&winner&&typeof quote==='string'?quote.trim().slice(0,80):'';
   side.slogan.textContent=line?'“'+line+'”':'';side.slogan.hidden=!line;
  }
  const fatality=fatalityLoser(model),effects=outcomeEffects(model);
  if(model.resolution==='double_no_show'&&mode==='completed')title.textContent='DOUBLE GHOSTED!';
  for(const [side,role] of [[a,'challenger'],[b,'defender']]){side.fatality.hidden=fatality!==role;side.box.classList.toggle('duel-fatality',fatality===role);
   const effect=effects[role]||'';side.effect.hidden=!effect;side.box.classList.toggle('duel-chicken',effect==='chicken');side.box.classList.toggle('duel-ghost',effect==='ghost');side.symbol.textContent=effect==='chicken'?'🐔':effect==='ghost'?'👻':'';side.stamp.textContent=effect==='chicken'?'CHICKEN OUT!':effect==='ghost'?'GHOSTED':'';
  }
  const comparable=model.hasSnapshot&&validScore(model.challengerBest)&&validScore(model.opponentBest);
  const underdog=comparable?(Number(model.challengerBest)<Number(model.opponentBest)?a:Number(model.opponentBest)<Number(model.challengerBest)?b:null):null;
  const liveA=model.challengerLockedIn===true,liveB=model.opponentLockedIn===true;
  for(const [side,best] of [[a,model.challengerBest],[b,model.opponentBest]]){
   side.starting.hidden=!['accepted','completed'].includes(mode);
   side.starting.textContent=model.hasSnapshot?'LOCKED STARTING BEST: '+score(best):'STARTING BEST NOT RECORDED';
   side.standing.hidden=side!==underdog;
   side.standing.textContent=side===underdog?'🐶 UNDERDOG':'';
   const active=mode==='accepted',locked=side===a?liveA:liveB;
   side.box.classList.toggle('duel-locked-in',active&&locked);
   side.box.classList.toggle('duel-awaiting-score',active&&!locked);
   side.value.hidden=true;
   if(active){side.valueLabel.hidden=false;side.valueLabel.textContent=locked?'🔒 LOCKED IN':'⏳ AWAITING SCORE';}
   else if(mode==='completed'||mode==='pending'){side.value.hidden=!side.valueLabel.textContent;}
  }
  gameName.textContent=model.game||'SELECT A GAME';const key=String(model.gameId||'')+'|'+String(model.game||'');
  if(key!==previousGame){previousGame=key;logoFor(logo,model.gameId,model.game);}
  detail.textContent=[model.detail,mode==='pending'&&!model.hasSnapshot?'Starting bests not recorded for this Duel.':'',mode==='accepted'&&model.liveCheckedAt?'Approved scores checked automatically':''].filter(Boolean).join(' • ');detail.hidden=!detail.textContent;
 }
 update();return {element:root,update,opponentSlot:b.frame,gameSlot:game};
}
const priority={issued:0,accepted:1,declined:2,completed:3};
export function groupDuelEvents(rows){
 const matches=new Map();
 for(const row of Array.isArray(rows)?rows:[]){
  if(!row?.duel_id||!Object.hasOwn(priority,row.event_type)||!row.challenger_name||!row.opponent_name||!row.game_name)continue;
  const old=matches.get(row.duel_id);
  if(!old||priority[row.event_type]>priority[old.event_type]||priority[row.event_type]===priority[old.event_type]&&String(row.occurred_at)>String(old.occurred_at))matches.set(row.duel_id,row);
 }
 return [...matches.values()].sort((a,b)=>String(b.occurred_at).localeCompare(String(a.occurred_at)));
}
export function matchModel(row,badges=[]){
 const badgeFor=name=>badges.find(b=>b.duel_id===row.duel_id&&handle(b.player)===handle(name))?.badge;
 return {mode:{issued:'pending',accepted:'accepted',declined:'declined',completed:'completed'}[row.event_type],challenger:row.challenger_name,opponent:row.opponent_name,game:row.game_name,winner:row.event_type==='completed'?row.winner_name:null,hasSnapshot:!!row.starting_bests_observed_at,challengerBest:row.challenger_starting_best,opponentBest:row.opponent_starting_best,challengerLockedIn:row.challenger_locked_in,opponentLockedIn:row.opponent_locked_in,liveCheckedAt:row.live_scores_checked_at,challengerScore:row.challenger_score,opponentScore:row.opponent_score,challengerSlogan:row.challenger_slogan,opponentSlogan:row.opponent_slogan,resolution:row.resolution_type,challengerBadge:badgeFor(row.challenger_name),opponentBadge:badgeFor(row.opponent_name),detail:row.event_type==='accepted'?'Scores concealed until the Duel is finalized.':row.event_type==='issued'?'Challenge issued • awaiting response or final status.':row.result_detail||''};
}
export function headToHead(rows,a,b){
 a=handle(a);b=handle(b);let aw=0,bw=0,draw=0;
 for(const row of groupDuelEvents(rows)){if(row.event_type!=='completed')continue;const pair=[handle(row.challenger_name),handle(row.opponent_name)];if(!pair.includes(a)||!pair.includes(b))continue;const w=handle(row.winner_name);if(w===a)aw++;else if(w===b)bw++;else if(row.resolution_type==='played')draw++;}
 return {aw,bw,draw};
}
export function mountDuelMatchHistory({mount,supabase,documentRef=document,canRefresh=()=>true}){
 const section=element(documentRef,'section','duel-match-history');
 const heading=element(documentRef,'h2','duel-section-title','⚔️ MATCHUP BOARD');
 const note=element(documentRef,'p','duel-history-note','Verified arcade Duel events • latest 100 events');
 const list=element(documentRef,'div','duel-history-list');list.append(element(documentRef,'p','duel-history-note','Loading verified matchups…'));section.append(heading,note,list);mount.append(section);
 let refreshTicket=0,previous='',linked=false;
 const previousModes=new Map();let initialized=false;
 const params=new URLSearchParams(globalThis.location?.search||'');const requested=params.get('result')||params.get('challenge');const target=/^[0-9a-f-]{36}$/i.test(requested||'')?requested:null;
 async function refresh(){
  if(!canRefresh())return;
  const ticket=++refreshTicket;
  try{
   const [events,badges]=await Promise.all([supabase.from('arcade_duel_public_events').select('duel_id,event_type,challenger_name,opponent_name,game_name,winner_name,result_detail,occurred_at,challenger_score,opponent_score,resolution_type,challenger_starting_best,opponent_starting_best,starting_bests_observed_at,challenger_locked_in,opponent_locked_in,live_scores_checked_at,challenger_slogan,opponent_slogan').order('occurred_at',{ascending:false}).limit(100),supabase.rpc('arcade_duel_active_badges')]);
   if(ticket!==refreshTicket||!canRefresh())return;if(events.error||!Array.isArray(events.data)){if(!previous)list.replaceChildren(element(documentRef,'p','duel-history-note','Verified matchups temporarily unavailable.'));return;}
   let all=events.data;
   if(target&&!all.some(e=>e.duel_id===target)){
    const exact=await supabase.from('arcade_duel_public_events').select('duel_id,event_type,challenger_name,opponent_name,game_name,winner_name,result_detail,occurred_at,challenger_score,opponent_score,resolution_type,challenger_starting_best,opponent_starting_best,starting_bests_observed_at,challenger_locked_in,opponent_locked_in,live_scores_checked_at,challenger_slogan,opponent_slogan').eq('duel_id',target).limit(20);
    if(ticket!==refreshTicket||!canRefresh())return;
    if(!exact.error&&Array.isArray(exact.data))all=all.concat(exact.data);
   }
   const rows=groupDuelEvents(all),active=Array.isArray(badges.data)?badges.data:[];
   const fingerprint=JSON.stringify([rows.map(({live_scores_checked_at,...row})=>({...row,live_score_check_started:!!live_scores_checked_at})),active]);if(fingerprint===previous)return;previous=fingerprint;
   list.replaceChildren();
   if(!rows.length){list.append(element(documentRef,'p','duel-history-note','No verified Duel events yet.'));return;}
   for(const row of rows){
    const arena=makeDuelArena(documentRef);const model=matchModel(row,active);arena.update(model);
    const record=headToHead(rows,row.challenger_name,row.opponent_name);
    const h2h=element(documentRef,'p','duel-head-to-head',row.challenger_name+' '+record.aw+' • HEAD TO HEAD • '+record.bw+' '+row.opponent_name+(record.draw?' • '+record.draw+' DRAW(S)':''));
    arena.element.append(h2h);
    if(Number.isFinite(Date.parse(row.occurred_at)))arena.element.append(element(documentRef,'p','duel-history-note',new Date(row.occurred_at).toLocaleDateString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',year:'numeric'})));
    const kind=outcomeSound(model);
    if(kind){
     const labels={fatality:'FATALITY',victory:'VICTORY',decline:'CHICKEN',ghost:'GHOSTED'};
     const replay=element(documentRef,"button","duel-victory-replay","▶ "+labels[kind]+" SOUND");
     replay.type="button";replay.addEventListener("click",()=>playDuelSound(kind));arena.element.append(replay);
     if(kind!=='victory'&&initialized&&previousModes.has(row.duel_id)&&previousModes.get(row.duel_id)!==model.mode)playDuelSound(kind);
    }
    previousModes.set(row.duel_id,model.mode);
    list.append(arena.element);
    if(!linked&&target===row.duel_id&&(params.has('result')||row.event_type!=='issued'&&model.mode!=='pending')){linked=true;arena.element.style.outline='2px solid #bf7cff';arena.element.scrollIntoView({block:'center'});}
   }
   initialized=true;
  }catch{if(ticket===refreshTicket&&canRefresh()&&!previous)list.replaceChildren(element(documentRef,'p','duel-history-note','Verified matchups temporarily unavailable.'));}
 }
 void refresh();return {refresh,destroy(){++refreshTicket;section.remove();}};
}
