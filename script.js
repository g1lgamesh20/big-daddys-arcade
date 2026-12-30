// Read-only score formatting from the same metadata used by score refresh.
// Current public entries also carry their scoring rule, so offline rendering
// of new timed scores works even before the metadata request finishes.
let arcadeGameScoring={};
const arcadeScoringReady=typeof fetch==='function'?fetch('./iscored-game-scoring.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(data=>{if(data?.schema_version===1&&data.games)arcadeGameScoring=data.games;}).catch(()=>{}):Promise.resolve();
window.arcadeScoreRule=function(record){
  const rule=arcadeGameScoring[String(record?.game_id||'')];
  if(rule)return rule.score_type+(rule.sort_ascending?':ascending':':descending');
  return record?.scoring_rule||'points:descending';
};
window.arcadeFormatScore=function(record,withUnits=false){
  const value=Number(record?.score);
  if(!Number.isSafeInteger(value)||value<0)return '—';
  if(window.arcadeScoreRule(record).startsWith('time:')){
    const seconds=Math.floor(value/1000);
    const fraction=String(record?.game_id)==='50333'?String(Math.floor((value%1000)/10)).padStart(2,'0'):String(value%1000).padStart(3,'0');
    return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')+'.'+fraction;
  }
  return value.toLocaleString('en-US')+(withUnits?' POINTS':'');
};
// A legacy monthly champion row is retained for win statistics, but Monthly Gold
// represents the same collectible trophy. Keep historical rows intact.
window.arcadeCountableAwards=function(rows){
  const gold=new Set(rows.filter(a=>a?.type==='gotm_podium_1').map(a=>String(a.player||'').trim().toUpperCase()+':'+String(a.event_month||a.date||'').slice(0,7)));
  return rows.filter(a=>a?.type!=='gotm_champion'||!gold.has(String(a.player||'').trim().toUpperCase()+':'+String(a.event_month||a.date||'').slice(0,7)));
};
// Guy Night reputation badges are operator-issued and never count as trophies.
const guyNightBadgeMeta=Object.freeze({
  scumbag:['🗑️','Scumbag of the Week','Guy Night cleanup duty — issued by Big Daddy.'],
  hero:['🦸','Hero of the Week','Recognized for a considerate or awesome act at Guy Night.'],
  missing:['🥛','Have You Seen Me?','Last seen at Guy Night. Whereabouts unknown. Arcade skills presumed deteriorating.'],
  late:['🐌','Unfashionably Late','For the guy who consistently arrives late.']
});
// Optimized transparent pixel-art sprite, embedded to avoid an extra image fetch.
const missingBadgeSprite='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAE8AAABQCAMAAABvatj6AAAAIGNIUk0AAHomAACAhAAA+gAAAIDoAAB1MAAA6mAAADqYAAAXcJy6UTwAAACQUExURf///wAGMw0QMg0RPQwRQfz35Q4jXwwQQDtBUwBL5AMmhlNYcwIFKvz35gEFMQEFMvDk1/Tv5+fs8Pv139PT1wVF2QFR6wEHNf39+Nvl8s3V6LvD16awyZGZtAEGNAEsldkLCuMEA90CAvOnnvfr2fvby/rJtAYkefR5aBRDzQEGMwI31mJidwk5zwQDAzUyLZ39JOcAAAABdFJOUwBA5thmAAAAAWJLR0QAiAUdSAAAAAd0SU1FB+oMFxcCLR21m2EAAAMDSURBVFjD7ZhrV+IwEIYZYNZFO2goxbrq2kYWV1nq//93O0lamhbIBXqOX3xPLxCah3cyk0I6Gn3rWwMInPpqHncZT2pNJx2pt9FE7oAO/YjnXQ3Mc/r7Gc+bzhy6judNBuYN7W/qGr+beF7S9CWiPo5ieXPw6jbOHiQORU85d/XhXRwPQAgnbwFJGkH0uENa8hXBPDV0bh5fMUYUgUAAQh9PuwzLMfR4VEuw1AmvmnsFJSEOYYyZa6rhFJbLxucAPB42YUXuIfJQw8wpviKKhyJz+MtW3WJyA+/BV3ps3yom8vI8lcf9U7Lf+XhjJ02krX8SCjbz8VSNUd5osVg8PPxiPT4+PT0/qxsLN+gWk7mVd/zCNct0uh2835Acm2t0pCGHl7p8nDzga6mZaH2m1UAE136eym9RSr5eFsQbSilfMecjFnrjfa0a+UtDeBwvllLzZCplXiheWRgeqQ8YxWe55uwG8qTqbXY2huWrfm14msnbq/wTzGN/Uux5hJqdomaVCsZHyjGKV3tU8QosuYVSzZOF8UcYzpMtT2ei5FBLhaZ9+50sNwLe9P0hgEeyNOOUIv2Vhc6O4ZHhrUs1foqXYUC8bMuM00Yyj2Pc89Lc+N7U+XhHP4+/XjvibaMDVOWiU2PqxQyI5mXo4X1of6R5qjtnotAJLrjMVbxodn7P8W4xhLdXejB3zWvSHwj4h3E8txpe4uaZ2+Vu69DO5q3gYt7W4nnqueWdvPWhzfPNj9t6FdPysKpFB7wb8s63KF7A/P3o8z6rVmfw5j0eXcjrx1t1RF1ewO/R3Mm7PN5LeSOYDOxvbPHSqq/zeWrs7y7mjTq89YA89PPeYv1xJxv2eU5+u7z1wDy7Ys65H7Q8MTCPDsu5qsTAPDrkrTy8pI23OqIDHgTy+A/oMZ7o1p932d/yqhMi2x/AvXsJ3Ob3FM+O179e3fsL+P19yfzL35r3vtvtsl1z6CmreSHPTCDJMUhiEbY4t9er+ycHzUbmEQKfKPQJUcTyLYA2GiWX8v4D/GbGxVpbvDsAAAAldEVYdGRhdGU6Y3JlYXRlADIwMjYtMTItMjNUMjM6MDE6MjgrMDA6MDBQ5q+3AAAAJXRFWHRkYXRlOm1vZGlmeQAyMDI2LTEyLTIzVDIzOjAxOjI4KzAwOjAwIbsXCwAAACh0RVh0ZGF0ZTp0aW1lc3RhbXAAMjAyNi0xMi0yM1QyMzowMjo0NSswMDowMDoh5ZAAAAAASUVORK5CYII=';
function renderBadgeIcon(element,type,icon,size){
  if(type!=='missing'){element.textContent=icon;return;}
  const img=document.createElement('img');img.src=missingBadgeSprite;img.alt='';img.setAttribute('aria-hidden','true');img.width=size;img.height=size;img.style.cssText='display:inline-block;vertical-align:middle;object-fit:contain;image-rendering:pixelated';element.append(img);
}
async function readGuyNightBadges(){
  const r=await fetch('https://jrqzwlowxofnyqpmjgkg.supabase.co/rest/v1/rpc/arcade_guy_night_badges',{method:'POST',headers:{apikey:'sb_publishable_AYOK3FB6Kw0Oun_Sugq1wQ_brAZ3VRi','Content-Type':'application/json'},body:'{}',cache:'no-store'});
  if(!r.ok)throw Error('Guy Night badges unavailable');
  const rows=await r.json();if(!Array.isArray(rows))throw Error('Invalid badge report');
  return rows.filter(b=>b&&b.active===true&&typeof b.player==='string'&&Object.hasOwn(guyNightBadgeMeta,b.badge));
}
// Player stat cards: read-only iScored scoreboard and permanent verified challenge trophy collection.
(function initArcadePlayerCards(){
  const dialog=document.querySelector('#player-dialog');
  const detail=document.querySelector('#player-card-detail');
  const list=document.querySelector('#player-card-list');
  const spotlight=document.querySelector('#player-spotlight');
  const close=document.querySelector('#player-close');
  const seeAll=document.querySelector('#player-see-all');
  let refreshProfilePerformance=null,activeProfileTab=0;
  let players=[], victories={}, gotmWins={}, verifiedAwards={}, dailyCounts={}, challengeCounts={thursday:{},monthly:{}}, selected='', previousFocus=null;
  // Operator-approved global default: Arcade character select (2026-11-27).
  // Saved per-device choices override it.
  const PLAYER_CARD_DEFAULT_STYLE='arcade';
  const PLAYER_CARD_STYLE_KEY='arcade-player-card-style-v1';
  const playerStyleSelect=document.querySelector('#arcade-player-card-style');
  const validPlayerStyles=new Set(['classic','arcade','flip']);
  // One authoritative runtime style. Old ?profilePreview links no longer control the design.
  let activePlayerCardStyle=PLAYER_CARD_DEFAULT_STYLE;
  try{
    const saved=localStorage.getItem(PLAYER_CARD_STYLE_KEY);
    if(validPlayerStyles.has(saved))activePlayerCardStyle=saved;
  }catch(_){}
  if(playerStyleSelect){
    playerStyleSelect.value=activePlayerCardStyle;
    playerStyleSelect.addEventListener('change',()=>{
      const next=playerStyleSelect.value;
      if(!validPlayerStyles.has(next))return;
      activePlayerCardStyle=next;
      try{localStorage.setItem(PLAYER_CARD_STYLE_KEY,next);}catch(_){}
      if(selected&&detail)showPlayer(selected);
    });
  }
  const dailyMilestones=[[5,'Getting Started'],[10,'Dedicated Challenger'],[25,'Champion Chaser'],[50,'Never Back Down']];
  const dateET=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  function makeCard(p,showPrivate=false){
    const card=document.createElement('article');card.className='player-stat-card';
    const portraitKey=String(p.player||'').trim().toUpperCase();
    if(/^(DON|SPC|VJG|POD|DAY|GPS|FO|KAK|RDG|BGR|MAB|RPS|SMS|LEY|BOB)$/.test(portraitKey)){
      const portrait=document.createElement('img');portrait.className='player-card-portrait';
      portrait.src='player-portraits/'+portraitKey+'.png';portrait.alt='Pixel-art portrait of '+portraitKey;
      portrait.loading='lazy';portrait.decoding='async';card.append(portrait);
    }
    const title=document.createElement('h3');title.textContent=p.player.toUpperCase();card.append(title);
    const rank=document.createElement('p');rank.className='player-stat-rank';rank.textContent='CURRENT RANK '+p.rank+' / '+players.length;card.append(rank);
    const stats=document.createElement('div');stats.className='player-stat-grid';
    for(const [label,value,emoji] of [['GOLD',p.gold,'🥇'],['SILVER',p.silver,'🥈'],['BRONZE',p.bronze,'🥉'],['THURSDAY WINS',victories[p.player]||0,'🏆'],['GOTM WINS',gotmWins[p.player]||0,'🌟'],['iSCORED POINTS',p.points,'⭐']]){
      const item=document.createElement('div');item.className='player-stat-cell';
      const number=document.createElement('strong');number.textContent=emoji+' '+Number(value||0).toLocaleString('en-US');
      const text=document.createElement('span');text.textContent=label;item.append(number,text);stats.append(item);
    }
    card.append(stats);
    const dailyTotal=dailyCounts[p.player]||0;
    const target=dailyMilestones.find(([goal])=>dailyTotal<goal);
    const progress=document.createElement('section');
    progress.setAttribute('aria-label','Beat the Champion verified Daily participation');
    progress.style.cssText='margin:12px 0;padding:12px;border:1px solid #fc78d5;border-radius:10px;background:rgba(30,8,44,.8);text-align:left';
    const progressTitle=document.createElement('strong');
    progressTitle.textContent='🎮 DAILY CHALLENGES • '+dailyTotal+' VERIFIED DAYS';
    progressTitle.style.cssText='color:#ffb7e9;font-size:12px;display:block;margin-bottom:5px';
    progress.append(progressTitle);
    const progressDesc=document.createElement('p');
    progressDesc.style.cssText='font-size:12px;color:#d9edff;margin:4px 0 8px';
    progressDesc.textContent=target?'NEXT TROPHY: '+target[1]+' • '+dailyTotal+' / '+target[0]:'ALL CURRENT DAILY PARTICIPATION MILESTONES UNLOCKED!';
    progress.append(progressDesc);
    if(target){
      const bar=document.createElement('div');
      bar.setAttribute('role','progressbar');
      bar.setAttribute('aria-label','Verified Daily challenges towards next milestone');
      bar.setAttribute('aria-valuemin','0');
      bar.setAttribute('aria-valuemax',String(target[0]));
      bar.setAttribute('aria-valuenow',String(dailyTotal));
      bar.style.cssText='width:100%;height:10px;border-radius:10px;overflow:hidden;background:#3d3056';
      const fill=document.createElement('div');
      fill.style.cssText='height:100%;border-radius:10px;background:linear-gradient(90deg,#a9fc6e,#ff66cc);width:'+Math.min(100,100*dailyTotal/target[0])+'%';
      bar.append(fill);progress.append(bar);
    }
    const progressHint=document.createElement('p');
    progressHint.style.cssText='font-size:10px;color:#c2bbd1;margin:7px 0 0';
    progressHint.textContent='One credit per verified challenge day. Unverified submissions do not count.';
    progress.append(progressHint);
    card.append(progress);
    // Thursday and GOTM progress use the same permanent verified ledger.
    // Verified champion awards also imply one participation credit.
    for(const [kind,heading,emoji,thresholds] of [
      ['thursday','THURSDAY CHALLENGES','🏆',[3,5,10,25]],
      ['monthly','GAME OF THE MONTH','🌟',[3,6,12,24,36,60]]]){
      const total=(challengeCounts[kind]||{})[p.player]||0;
      const next=thresholds.find(n=>n>total);
      const panel=document.createElement('section');
      panel.className='player-challenge-milestone';
      panel.style.cssText='margin:9px 0;padding:10px 12px;border:1px solid #fc78d5;border-radius:10px;background:rgba(30,8,44,.8);text-align:left';
      const headingEl=document.createElement('strong');
      headingEl.style.cssText='color:#ffb7e9;font-size:12px;display:block;margin-bottom:6px';
      headingEl.textContent=emoji+' '+heading+' • '+total+' VERIFIED';
      const msg=document.createElement('p');
      msg.style.cssText='font-size:12px;color:#d9edff;margin:4px 0 8px';
      msg.textContent=next?'NEXT MILESTONE • '+total+' / '+next:'ALL CURRENT PARTICIPATION MILESTONES UNLOCKED!';
      panel.append(headingEl,msg);
      if(next){
        const track=document.createElement('div');
        track.setAttribute('role','progressbar');
        track.setAttribute('aria-label',heading+' progress');
        track.setAttribute('aria-valuemin','0');
        track.setAttribute('aria-valuemax',String(next));
        track.setAttribute('aria-valuenow',String(total));
        track.style.cssText='width:100%;height:10px;border-radius:10px;overflow:hidden;background:#3d3056';
        const fill=document.createElement('div');
        fill.style.cssText='height:100%;border-radius:10px;background:linear-gradient(90deg,#a9fc6e,#ff66cc);width:'+Math.min(100,100*total/next)+'%';
        track.append(fill);panel.append(track);
      }
      card.append(panel);
    }
    const earned=verifiedAwards[p.player]||[];
    const section=document.createElement('section');
    section.className='player-verified-trophies';
    section.setAttribute('aria-label','Verified Trophy Room');
    section.style.cssText='margin:12px 0 2px;padding:12px;border:1px solid #70f6e5;border-radius:10px;background:rgba(14,18,44,.8);text-align:left';
    const header=document.createElement('strong');
    header.textContent='🏆 TROPHY ROOM • '+earned.length+' VERIFIED';
    header.style.cssText='display:block;color:#aaff78;font-size:13px;margin-bottom:7px';
    section.append(header);
    if(!earned.length){
      const empty=document.createElement('p');
      empty.style.cssText='margin:0;color:#d0d5e9;font-size:12px';
      empty.dataset.publicAwardEmpty='true';
      empty.textContent='No verified challenge trophies yet. Your collection starts with your first verified achievement!';
      section.append(empty);
    }else{
      const formatAward=(award)=>{
        const entry=document.createElement('div');
        entry.style.cssText='padding:8px;margin:5px 0;border:1px solid rgba(112,246,229,.22);border-radius:7px;background:rgba(7,12,29,.75)';
        const name=document.createElement('strong');
        name.style.cssText='display:block;color:#ffbaed;font-size:12px';
        const isDailyGold=award.type==='daily_champion';
        if(isDailyGold){
          entry.style.borderColor='rgba(255,215,92,.65)';
          entry.style.boxShadow='0 0 12px rgba(255,205,86,.17)';
          name.style.color='#ffe37c';
        }
        name.textContent=(isDailyGold?'🥇 ':'🏆 ')+String(award.name||'Verified Achievement')+(isDailyGold?' • GOLD':'');
        const info=document.createElement('span');
        info.style.cssText='display:block;color:#e4ecff;font-size:12px;margin-top:3px;overflow-wrap:anywhere';
        info.textContent=String(award.game||'')+' • '+String(award.date||'');
        entry.append(name,info);
        return entry;
      };
      for(const award of earned.slice(0,3))section.append(formatAward(award));
      const room=document.createElement('details');
      room.className='player-trophy-room-expanded';
      room.style.cssText='margin-top:10px;border-top:1px solid rgba(112,246,229,.3);padding-top:8px';
      const toggle=document.createElement('summary');
      toggle.style.cssText='color:#8fe9ff;font-weight:800;font-size:12px;cursor:pointer;padding:5px;min-height:32px';
      toggle.textContent='VIEW FULL TROPHY ROOM • '+earned.length+' VERIFIED';
      room.append(toggle);
      const categories=[
        ['Thursday Champions',a=>a.type==='thursday_champion'],
        ['Daily Challenges',a=>String(a.type||'').startsWith('daily_')],
        ['Game of the Month',a=>String(a.type||'').startsWith('gotm_')||String(a.type||'').startsWith('monthly_')],
        ['Gold Mastery',a=>a.type==='golden_encore_milestone'],
        ['Duel Achievements',a=>String(a.type||'').startsWith('duel_')],
        ['Daily Retro Trivia',a=>String(a.type||'').startsWith('trivia_')],
        ['Seasonal Achievements',a=>window.arcadeTrophyPoints?.isSeasonAchievement(a,window.arcadePublicAchievementCatalog||{})],
        ['Arcade Olympics',a=>/^(arcade_olympics_|olympic_)/.test(a.type||'')&&a.type!=='olympic_founding'],
        ['Legacy Achievements',a=>a.type==='olympic_founding'],
        ['Other Achievements',a=>!window.arcadeTrophyPoints?.isSeasonAchievement(a,window.arcadePublicAchievementCatalog||{})&&!/^(arcade_olympics_|olympic_)/.test(a.type||'')&&!String(a.type||'').startsWith('duel_')&&!String(a.type||'').startsWith('trivia_')&&!['thursday_champion','golden_encore_milestone'].includes(a.type)&&!String(a.type||'').startsWith('daily_')&&!String(a.type||'').startsWith('gotm_')&&!String(a.type||'').startsWith('monthly_')]
      ];
      for(const [heading,belongs] of categories){
        const entries=earned.filter(belongs);
        if(!entries.length)continue;
        const group=document.createElement('div');
        const title=document.createElement('h4');
        title.style.cssText='font-size:12px;color:#aaff78;letter-spacing:.05em;margin:12px 0 5px';
        title.textContent=heading+' ('+entries.length+')';
        group.append(title);
        for(const award of entries)group.append(formatAward(award));
        room.append(group);
      }
      section.append(room);
    }
    // Private earned-only awards never join the public trophy ledger or standings.
    if(showPrivate&&typeof window.arcadeFetchPrivateAwards==='function'){
      window.arcadeFetchPrivateAwards(p.player).then(awards=>{
        if(!section.isConnected||!Array.isArray(awards))return;
        let addedPrivate=0;
        for(const award of awards){
          if(typeof award?.name!=='string'||typeof award?.description!=='string'||typeof award?.icon!=='string')continue;
          const entry=document.createElement('div');entry.dataset.privateAwardEntry='true';
          entry.style.cssText='padding:10px;margin:8px 0;border:1px solid #ffb6ee;border-radius:8px;background:rgba(36,12,48,.8)';
          const title=document.createElement('strong');title.style.cssText='display:block;color:#ffbaed;font-size:13px';
          title.textContent=award.icon+' '+award.name;
          const description=document.createElement('p');description.style.cssText='font-size:12px;color:#e4ecff;margin:5px 0';
          description.textContent=award.description;
          const date=document.createElement('small');date.textContent=typeof award.date==='string'?award.date:'';
          entry.append(title,description,date);section.append(entry);addedPrivate++;
        }
        if(addedPrivate){header.dataset.publicAwardHeader=header.textContent;header.textContent='🏆 TROPHY ROOM • '+(earned.length+addedPrivate)+' VERIFIED';const empty=section.querySelector('[data-public-award-empty]');if(empty)empty.hidden=true;}
      }).catch(()=>{});
    }
    card.append(section);
    return card;
  }

  // Character-select profile: reuse the existing verified card, without changing the homepage Spotlight.
  function makeProfile(p){
    const card=makeCard(p,true), shell=document.createElement('section');
    shell.className='arcade-character-profile';
    shell.style.cssText='border:2px solid #ff55c8;border-radius:15px;padding:13px;background:linear-gradient(145deg,#1a0a34,#060b22);box-shadow:0 0 22px #ff46b73d;color:white';
    const heading=document.createElement('div');
    heading.className='arcade-profile-heading';
    heading.style.cssText='text-align:center;margin-bottom:12px;padding:12px;border:1px solid #7dff65;border-radius:10px;background:radial-gradient(ellipse at top,#32204b,#0b0b20)';
    const kicker=document.createElement('p');
    kicker.className='arcade-profile-kicker';
    kicker.textContent='★ SELECT YOUR LEGEND ★';
    kicker.style.cssText='color:#80ff65;font:900 12px system-ui,sans-serif;letter-spacing:.15em;margin:0 0 8px';
    const portrait=card.querySelector('.player-card-portrait');
    if(portrait){heading.classList.add('has-portrait');portrait.style.cssText='display:block;max-width:150px;max-height:150px;object-fit:contain;margin:0 auto 8px;image-rendering:pixelated';heading.append(kicker,portrait);}
    else heading.append(kicker);
    const name=document.createElement('h3');name.textContent=p.player;
    name.style.cssText='font:900 clamp(23px,6vw,38px) Impact,system-ui,sans-serif;letter-spacing:.09em;color:#fff;text-shadow:0 0 12px #ff54c8;margin:4px 0';
    const rank=document.createElement('p');rank.className='arcade-profile-rank';rank.textContent='PLAYER '+String(p.rank).padStart(2,'0')+' / '+players.length;
    rank.style.cssText='font:800 12px system-ui,sans-serif;color:#7beeff;margin:0';
    // Equal side columns keep the name centered beneath the portrait, regardless of badges.
    const nameRow=document.createElement('div');nameRow.className='arcade-profile-name-row';
    nameRow.style.cssText='display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;width:100%;gap:4px';
    name.style.gridColumn='2';name.style.textAlign='center';
    const badgeGroup=document.createElement('div');
    badgeGroup.style.cssText='grid-column:3;display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-start;gap:3px;min-width:0';
    nameRow.append(name,badgeGroup);heading.append(nameRow,rank);
    // Temporary Duel reputation is intentionally separate from the trophy ledger.
    const badgeDetails=document.createElement('div');badgeDetails.className='arcade-profile-badge-details';
    badgeDetails.hidden=true;badgeDetails.style.cssText='margin:8px 0;color:#ffe1f6;font:600 12px/1.5 system-ui;overflow-wrap:anywhere';
    heading.append(badgeDetails);
    const badgeMeta={chicken:['🐔','THE CHICKEN','YOU TALKED THE TALK… THEN BAWKED THE BAWK!'],ghost:['👻','THE GHOST','LAST SEEN TALKING TRASH.'],warrior:['🛡️','VALIANT WARRIOR','You answered the call. You fought with honor. You lost spectacularly!'],gladiator:['⚔️','THE GLADIATOR','CHALLENGE ACCEPTED. RIVAL DEFEATED.']};
    const badgeKey='sb_publishable_AYOK3FB6Kw0Oun_Sugq1wQ_brAZ3VRi';
    fetch('https://jrqzwlowxofnyqpmjgkg.supabase.co/rest/v1/rpc/arcade_duel_active_badges',{method:'POST',headers:{apikey:badgeKey,'Content-Type':'application/json'},body:'{}',cache:'no-store'})
      .then(r=>{if(!r.ok)throw Error('Badge lookup unavailable');return r.json();})
      .then(rows=>{
        if(!name.isConnected||!Array.isArray(rows))return;
        for(const b of rows.filter(x=>x.player===p.player&&Date.parse(x.expires_at)>Date.now())){
          const meta=badgeMeta[b.badge];if(!meta)continue;
          const button=document.createElement('button');button.type='button';button.textContent=meta[0];
          button.setAttribute('aria-label',meta[1]+' — '+b.game_name);button.setAttribute('aria-expanded','false');
          button.style.cssText='font-size:24px;vertical-align:middle;padding:3px;border:1px solid #ff55c8;border-radius:8px;background:#261238;color:white;cursor:pointer;min-width:42px;min-height:42px';
          button.addEventListener('click',()=>{
            const open=button.getAttribute('aria-expanded')==='true';
            badgeGroup.querySelectorAll('button').forEach(x=>x.setAttribute('aria-expanded','false'));
            button.setAttribute('aria-expanded',String(!open));badgeDetails.hidden=open;
            badgeDetails.textContent=meta[1]+' • '+meta[2]+' • '+b.game_name+' vs '+b.opponent+' • '+(b.result_detail||'')+' • Expires '+new Date(b.expires_at).toLocaleString('en-US',{timeZone:'America/New_York',dateStyle:'medium',timeStyle:'short'})+' ET, or upon qualifying Duel participation.';
          });
          badgeGroup.append(button);
          const remaining=Date.parse(b.expires_at)-Date.now();if(remaining<2147483647)setTimeout(()=>{button.remove();badgeDetails.hidden=true;},Math.max(0,remaining));
        }
      }).catch(()=>{});
    fetch('https://jrqzwlowxofnyqpmjgkg.supabase.co/rest/v1/rpc/arcade_honorless_dog_players',{method:'POST',headers:{apikey:badgeKey,'Content-Type':'application/json'},body:'{}',cache:'no-store'})
      .then(r=>{if(!r.ok)throw Error('Dog badge unavailable');return r.json();})
      .then(rows=>{
        if(!name.isConnected||!Array.isArray(rows))return;
        const dog=rows.find(x=>x.player===p.player&&x.active===true);
        if(!dog)return;
        const button=document.createElement('button');button.type='button';button.textContent='🐕';
        button.setAttribute('aria-label','THE HONORLESS DOG');button.setAttribute('aria-expanded','false');
        button.style.cssText='font-size:24px;vertical-align:middle;padding:3px;border:1px solid #ff6464;border-radius:8px;background:#391525;color:white;cursor:pointer;min-width:42px;min-height:42px';
        button.addEventListener('click',()=>{
          const open=button.getAttribute('aria-expanded')==='true';
          badgeGroup.querySelectorAll('button').forEach(x=>x.setAttribute('aria-expanded','false'));
          button.setAttribute('aria-expanded',String(!open));badgeDetails.hidden=open;
          badgeDetails.textContent='THE HONORLESS DOG • Violation of the Arcade Honor Code • Issued '+new Date(dog.issued_at).toLocaleDateString('en-US',{timeZone:'America/New_York'})+' • Only Big Daddy can grant a pardon.';
        });
        badgeGroup.append(button);
      }).catch(()=>{});
    // Current performance badges share one read-only projection with Overall Leaders.
    let performanceRenderToken=0;
    async function refreshPerformance(){
      const token=++performanceRenderToken;
      const badges=await (window.arcadeFetchPerformanceBadges?.()||Promise.resolve(new Map()));
      if(token!==performanceRenderToken||!name.isConnected||dialog.hidden)return;
      const wanted=[...(badges.get(p.player)||[])];
      const old=[...badgeGroup.querySelectorAll('[data-performance-badge]')];
      if(old.map(x=>x.dataset.performanceBadge).join(',')===wanted.join(','))return;
      if(old.some(x=>x.getAttribute('aria-expanded')==='true'))badgeDetails.hidden=true;
      old.forEach(x=>x.remove());
      for(const id of wanted){
        const [icon,label,description]=window.arcadePerformanceBadgeMeta[id];
        const button=document.createElement('button');button.type='button';button.textContent=icon;button.dataset.performanceBadge=id;
        button.setAttribute('aria-label',label);button.setAttribute('aria-expanded','false');
        button.style.cssText='font-size:24px;padding:3px;border:1px solid #7dff65;border-radius:8px;background:#182c25;color:white;cursor:pointer;min-width:42px;min-height:42px';
        button.addEventListener('click',()=>{
          const open=button.getAttribute('aria-expanded')==='true';
          badgeGroup.querySelectorAll('button').forEach(x=>x.setAttribute('aria-expanded','false'));
          button.setAttribute('aria-expanded',String(!open));badgeDetails.hidden=open;badgeDetails.textContent=label+' • '+description;
        });
        badgeGroup.append(button);
      }
    }
    let guyNightRenderToken=0;
    async function refreshGuyNight(){
      const token=++guyNightRenderToken;
      const rows=await readGuyNightBadges().catch(()=>[]);
      if(token!==guyNightRenderToken||!name.isConnected||dialog.hidden)return;
      const wanted=rows.filter(b=>b.player===p.player);
      const old=[...badgeGroup.querySelectorAll('[data-guy-night-badge]')];
      if(old.map(x=>x.dataset.guyNightBadge+':'+x.dataset.issuedAt).join(',')===wanted.map(b=>b.badge+':'+b.issued_at).join(','))return;
      if(old.some(x=>x.getAttribute('aria-expanded')==='true'))badgeDetails.hidden=true;
      old.forEach(x=>x.remove());
      for(const b of wanted){
        const [icon,label,description]=guyNightBadgeMeta[b.badge],button=document.createElement('button');
        button.type='button';renderBadgeIcon(button,b.badge,icon,34);button.dataset.guyNightBadge=b.badge;button.dataset.issuedAt=b.issued_at;
        button.setAttribute('aria-label',label);button.setAttribute('aria-expanded','false');
        button.style.cssText='font-size:24px;padding:3px;border:1px solid '+(b.badge==='hero'?'#71ff82':b.badge==='late'?'#efb05e':'#ff6464')+';border-radius:8px;background:'+(b.badge==='hero'?'#182c25':b.badge==='late'?'#392917':'#391525')+';color:white;cursor:pointer;min-width:42px;min-height:42px';
        button.addEventListener('click',()=>{
          const open=button.getAttribute('aria-expanded')==='true';
          badgeGroup.querySelectorAll('button').forEach(x=>x.setAttribute('aria-expanded','false'));
          button.setAttribute('aria-expanded',String(!open));badgeDetails.hidden=open;
          badgeDetails.textContent=label+' • '+description+' • Issued '+new Date(b.issued_at).toLocaleDateString('en-US',{timeZone:'America/New_York'})+(['missing','late'].includes(b.badge)?' • Active until Big Daddy removes it.':' • Active until Big Daddy removes or reassigns it.');
        });
        badgeGroup.append(button);
      }
    }
    refreshProfilePerformance=()=>{void refreshPerformance();void refreshGuyNight();};
    refreshProfilePerformance();
    const tabs=document.createElement('div');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Player profile views');
    tabs.style.cssText='display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;margin:12px 0';
    const panels=document.createElement('div');
    const overview=document.createElement('section'),achievements=document.createElement('section'),history=document.createElement('section'),advanced=document.createElement('section');
    const sections=[overview,achievements,history,advanced],labels=['OVERVIEW','TROPHIES','HISTORY','STATS'];
    let statsStarted=false;
    const stat=card.querySelector('.player-stat-grid');
    if(stat)overview.append(stat);
    for(const item of [...card.children]){
      if(item.classList?.contains('player-verified-trophies'))achievements.append(item);
      else if(item.tagName==='SECTION'&&item!==stat)overview.append(item);
    }
    const earned=[...(verifiedAwards[p.player]||[])].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||String(a.id||'').localeCompare(String(b.id||'')));
    const featured=document.createElement('section');featured.style.cssText='margin:12px 0;padding:12px;border:1px solid #ffcb55;border-radius:10px;background:#18102b';
    const title=document.createElement('h4');title.textContent='🏆 FEATURED TROPHIES';title.style.cssText='color:#ffda6d;font:900 14px system-ui,sans-serif;margin:0 0 9px';
    featured.append(title);
    // Prefer scarce champion/mastery awards; break ties by newest verified date.
    const priority=a=>({gotm_champion:6,thursday_champion:5,daily_champion:4,golden_encore_milestone:3,monthly_benchmark:2,monthly_average:2})[a.type]||1;
    const picks=[...earned].sort((a,b)=>priority(b)-priority(a)||String(b.date||'').localeCompare(String(a.date||''))||String(a.id||'').localeCompare(String(b.id||''))).slice(0,3);
    if(!picks.length){const empty=document.createElement('p');empty.textContent='YOUR FIRST VERIFIED TROPHY IS WAITING!';empty.style.cssText='color:#b7e9ff;font-size:12px';featured.append(empty);}
    for(const award of picks){
      const entry=document.createElement('div');entry.style.cssText='padding:9px 7px;border-top:1px solid #ffcc5540;font:700 12px/1.5 system-ui,sans-serif';
      const strong=document.createElement('strong');strong.textContent='★ '+String(award.name||'VERIFIED TROPHY');strong.style.color='#ffb5eb';
      const sub=document.createElement('div');sub.textContent=[award.game,award.date].filter(Boolean).join(' • ');sub.style.color='#bce9ff';
      entry.append(strong,sub);featured.append(entry);
    }
    overview.prepend(featured);
    const h=document.createElement('h4');h.textContent='★ VERIFIED CAREER HIGHLIGHTS';h.style.cssText='color:#7dff65;font:900 14px system-ui,sans-serif';
    history.append(h);
    if(!earned.length){const empty=document.createElement('p');empty.textContent='NO VERIFIED TROPHY HISTORY YET.';history.append(empty);}
    else for(const award of earned){
      const item=document.createElement('article');item.style.cssText='margin:7px 0;padding:10px;border-left:3px solid #ff60c7;background:#10102b;border-radius:5px;font:600 12px/1.6 system-ui,sans-serif';
      const date=document.createElement('div');date.textContent=String(award.date||'DATE UNKNOWN');date.style.color='#7dff65';
      const label=document.createElement('strong');label.textContent=String(award.name||'VERIFIED TROPHY');label.style.color='#ffb5eb';
      const game=document.createElement('div');game.textContent=String(award.game||'');game.style.color='#c3e9ff';
      item.append(date,label,game);history.append(item);
    }
    const buttons=labels.map((label,i)=>{
      const btn=document.createElement('button');btn.type='button';btn.textContent=label;btn.id='arcade-profile-tab-'+i;
      btn.setAttribute('role','tab');btn.setAttribute('aria-controls','arcade-profile-panel-'+i);
      btn.style.cssText='min-width:0;padding:12px 3px;border:1px solid #ff55c8;border-radius:7px;background:#190b2d;color:#fff;font:900 clamp(9px,2.5vw,12px) system-ui,sans-serif;cursor:pointer';
      tabs.append(btn);return btn;
    });
    function activate(index,focus=false){
      activeProfileTab=index;
      if(index===3&&!statsStarted){statsStarted=true;if(window.arcadeAdvancedPlayerStats)void window.arcadeAdvancedPlayerStats.mount(advanced,p,earned).catch(()=>{advanced.textContent='Advanced statistics temporarily unavailable.';});else advanced.textContent='Advanced statistics temporarily unavailable.';}
      buttons.forEach((btn,i)=>{const on=i===index;btn.setAttribute('aria-selected',String(on));btn.tabIndex=on?0:-1;btn.style.background=on?'#71316f':'#190b2d';btn.style.borderColor=on?'#8cff6e':'#ff55c8';sections[i].hidden=!on;});
      if(focus)buttons[index].focus();
    }
    buttons.forEach((btn,i)=>btn.addEventListener('click',()=>activate(i)));
    function tabKeys(event){if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const available=buttons.map((b,i)=>({b,i})).filter(x=>event.currentTarget.contains(x.b));if(!available.length)return;const selectedIndex=available.findIndex(x=>x.b.getAttribute('aria-selected')==='true');const pos=event.key==='Home'?0:event.key==='End'?available.length-1:(Math.max(0,selectedIndex)+(event.key==='ArrowRight'?1:available.length-1))%available.length;activate(available[pos].i,true);}
    tabs.addEventListener('keydown',tabKeys);
    sections.forEach((section,i)=>{section.id='arcade-profile-panel-'+i;section.setAttribute('role','tabpanel');section.setAttribute('aria-labelledby',buttons[i].id);section.tabIndex=0;panels.append(section);});
    activate(activeProfileTab);
    shell.append(heading,tabs,panels);
    // Shared live panels, with three distinct presentation styles.
    const preview=activePlayerCardStyle;
    shell.dataset.playerCardStyle=preview;
    const styleLabel=document.createElement('div');
    styleLabel.className='arcade-player-style-indicator';
    styleLabel.textContent='CARD STYLE: '+({classic:'CLASSIC • 4 TABS',arcade:'ARCADE • 4 TABS',flip:'COLLECTOR • FLIP CARD'})[preview];
    shell.prepend(styleLabel);
    if(preview==='classic'){
      shell.classList.add('arcade-profile-classic');
      kicker.textContent='PLAYER PROFILE';
      rank.textContent='CURRENT RANK #'+p.rank+' / '+players.length;
      if(stat)overview.prepend(stat);
    }
    if(preview==='arcade'||preview==='flip'){
      shell.classList.add('arcade-profile-preview','arcade-profile-preview-'+preview);
      const notice=document.createElement('div');
      notice.className='arcade-profile-preview-notice';
      notice.textContent=preview==='arcade'?'★ CHARACTER SELECT • FOUR TABS ★':'★ COLLECTOR CARD • FLIP ★';
      shell.prepend(notice);
      const portrait=heading.querySelector('.player-card-portrait');
      if(portrait)portrait.classList.add('arcade-preview-portrait');
      const trophy=overview.querySelector('section');
      if(trophy&&trophy.querySelector('h4')?.textContent.includes('FEATURED TROPHIES')){
        trophy.classList.add('arcade-preview-featured');
        trophy.querySelectorAll('div').forEach(el=>el.classList.add('arcade-preview-trophy-slot'));
      }
      if(preview==='arcade'){
        // Visibly different cabinet layout: portrait/name marquee above a two-column
        // stat-and-trophy dashboard. Preserve all four tab panels.
        const marquee=document.createElement('div');
        marquee.className='arcade-preview-select-marquee';
        marquee.style.cssText='display:flex;align-items:center;justify-content:center;gap:8px';
        const label=document.createElement('span');label.textContent='PLAYER SELECTED';
        const arrow=(step,symbol,description)=>{
          const button=document.createElement('button');button.type='button';button.textContent=symbol;
          button.dataset.playerStep=String(step);button.setAttribute('aria-label',description);
          button.style.cssText='min-width:44px;min-height:44px;padding:4px 8px;border:1px solid #ff55c8;border-radius:7px;background:#190b2d;color:inherit;font:inherit;cursor:pointer';
          button.disabled=players.length<2;
          button.addEventListener('click',()=>{
            const current=players.findIndex(x=>x.player===p.player);
            if(current<0||players.length<2)return;
            showPlayer(players[(current+step+players.length)%players.length].player);
            detail.querySelector('[data-player-step="'+step+'"]')?.focus();
          });
          return button;
        };
        marquee.append(arrow(-1,'◀','Previous player'),label,arrow(1,'▶','Next player'));
        heading.append(marquee);
        const overviewDashboard=document.createElement('div');
        overviewDashboard.className='arcade-preview-dashboard';
        const statsPanel=document.createElement('section');
        statsPanel.className='arcade-preview-stats-panel';
        const statsHeading=document.createElement('h4');
        statsHeading.textContent='⚡ PLAYER STATS';
        statsPanel.append(statsHeading);
        if(stat)statsPanel.append(stat);
        overviewDashboard.append(statsPanel);
        if(trophy)overviewDashboard.append(trophy);
        overview.prepend(overviewDashboard);
        const tabTitle=document.createElement('div');
        tabTitle.className='arcade-preview-tab-title';
        tabTitle.textContent='★ SELECT PROFILE SCREEN ★';
        shell.insertBefore(tabTitle,tabs);
      }
      const footer=document.createElement('div');
      footer.className='arcade-profile-preview-footer';
      footer.textContent='👾 INSERT COIN • BECOME A LEGEND 👾';
      shell.append(footer);
      if(preview==='flip'){
        const front=document.createElement('div'),back=document.createElement('div');
        front.className='arcade-preview-front';back.className='arcade-preview-back';
        const flipFront=document.createElement('button'),flipBack=document.createElement('button'),flipStats=document.createElement('button');
        flipFront.type='button';flipBack.type='button';flipStats.type='button';
        flipFront.className='arcade-preview-flip-button';flipBack.className='arcade-preview-flip-button';flipStats.className='arcade-preview-flip-button arcade-preview-stats-shortcut';
        flipStats.textContent='📈 VIEW ADVANCED STATS';
        flipFront.textContent='↻ FLIP CARD • VIEW CAREER RECORD';
        flipBack.textContent='↶ FLIP BACK • PLAYER CARD';
        const backTitle=document.createElement('h3');backTitle.className='arcade-preview-back-title';
        backTitle.textContent='★ PLAYER CAREER RECORD ★';
        // Preserve original live tab and panel implementations; only reorganize the opt-in preview.
        tabs.removeChild(buttons[0]);overview.remove();
        overview.removeAttribute('role');overview.removeAttribute('aria-labelledby');overview.removeAttribute('tabindex');
        const backTabs=document.createElement('div');backTabs.className='arcade-preview-back-tabs';
        backTabs.setAttribute('role','tablist');backTabs.setAttribute('aria-label','Collector card career views');
        backTabs.append(buttons[1],buttons[2],buttons[3]);backTabs.addEventListener('keydown',tabKeys);
        const backPanels=document.createElement('div');backPanels.className='arcade-preview-back-panels';
        backPanels.append(achievements,history,advanced);
        const actions=document.createElement('div');actions.className='arcade-preview-flip-actions';actions.append(flipFront,flipStats);
        front.append(heading,actions,overview);
        back.append(backTitle,flipBack,backTabs,backPanels);
        tabs.remove();panels.remove();
        footer.before(front,back);
        let lastBackTab=activeProfileTab>0?activeProfileTab:1;
        function showSide(side,index){
          const isBack=side==='back';
          if(!isBack&&activeProfileTab>0)lastBackTab=activeProfileTab;
          front.hidden=isBack;back.hidden=!isBack;
          if(isBack){lastBackTab=index??(activeProfileTab>0?activeProfileTab:lastBackTab);activate(lastBackTab);}
          else activate(0);
          overview.hidden=isBack;
        }
        function focusSide(target){
          shell.closest('.leaders-dialog-inner')?.scrollTo({top:0,behavior:'auto'});
          target.focus({preventScroll:true});
        }
        flipFront.addEventListener('click',()=>{showSide('back');focusSide(buttons[activeProfileTab]);});
        flipStats.addEventListener('click',()=>{showSide('back',3);focusSide(buttons[3]);});
        flipBack.addEventListener('click',()=>{showSide('front');focusSide(flipFront);});
        showSide(activeProfileTab>0?'back':'front');
      }
    }
    return shell;
  }
  let featuredRenderKey=null;
  function featured(){
    if(!players.length){featuredRenderKey=null;if(spotlight.textContent!=='AWAITING VERIFIED PLAYER DATA')spotlight.textContent='AWAITING VERIFIED PLAYER DATA';return;}
    // Rotate fairly: every eligible player appears once before the cycle repeats.
    const sorted=[...players].sort((a,b)=>a.player.localeCompare(b.player));
    const day=Math.floor(Date.parse(dateET()+'T12:00:00Z')/86400000);
    const p=sorted[((day%sorted.length)+sorted.length)%sorted.length];
    const key=JSON.stringify([p.player,p.rank,players.length,p.gold,p.silver,p.bronze,p.points,victories[p.player]||0,gotmWins[p.player]||0,dailyCounts[p.player]||0,(challengeCounts.thursday||{})[p.player]||0,(challengeCounts.monthly||{})[p.player]||0,(verifiedAwards[p.player]||[]).map(a=>[a.type,a.name,a.game,a.date])]);
    if(key===featuredRenderKey&&spotlight.firstElementChild)return;
    spotlight.replaceChildren(makeCard(p));featuredRenderKey=key;
  }
  function showPlayer(name){
    const p=players.find(x=>x.player===String(name).trim().toUpperCase())||players[0];if(!p)return;
    selected=p.player;detail.replaceChildren(makeProfile(p));
    list.querySelectorAll('button').forEach(b=>b.setAttribute('aria-current',b.dataset.player===selected?'true':'false'));
  }
  function open(name){if(!players.length)return;activeProfileTab=0;previousFocus=document.activeElement;dialog.hidden=false;document.body.classList.add('player-dialog-open');showPlayer(name||players[0].player);close.focus();}
  function dismiss(){dialog.hidden=true;document.body.classList.remove('player-dialog-open');previousFocus?.focus?.();}
  function browse(){list.replaceChildren();players.forEach(p=>{const b=document.createElement('button');b.type='button';b.className='player-browse-button';b.dataset.player=p.player;b.textContent='#'+p.rank+' '+p.player;b.addEventListener('click',()=>showPlayer(p.player));list.append(b);});}
  window.arcadeSetPlayers=function(rows){
    players=rows.map((r,i)=>({...r,rank:i+1,player:String(r.player).trim().toUpperCase()}));
    browse();featured();if(!dialog.hidden)showPlayer(selected);
  };
  window.arcadeOpenPlayer=open;
  close.addEventListener('click',dismiss);
  dialog.addEventListener('click',e=>{if(e.target===dialog)dismiss();});
  seeAll.addEventListener('click',()=>open());
  document.addEventListener('keydown',e=>{if(dialog.hidden)return;if(e.key==='Escape'){e.stopPropagation();dismiss();}if(e.key==='Tab'){
    const els=[...dialog.querySelectorAll('button:not([disabled]),select:not([disabled])')].filter(el=>el.tabIndex>=0&&!el.closest('[hidden]'));if(!els.length)return;
    const first=els[0],last=els[els.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  }});
  async function refreshWins(){try{
    const res=await window.arcadeReadFeed('verified-challenge-awards.json');
    if(!res.ok)return;
    const data=await res.json();
    if(data.schema_version!==1||!Array.isArray(data.awards))return;
    data.awards.push(...await window.arcadeFetchDuelAwards(),...await (window.arcadeFetchFightClubAwards?.()||[]),...await (window.arcadeFetchTriviaAwards?.()||[]),...await (window.arcadeFetchGuyNightAwards?.()||[]));
    const counts={}, monthly={}, detail={}, seen=new Set(), dailyDays={};
    for(const award of data.awards){
      if(!award||typeof award.id!=='string'||!award.id.trim()
          ||typeof award.player!=='string'||!award.player.trim()
          ||typeof award.date!=='string')continue;
      if(seen.has(award.id))continue; // A verified award ID counts only once.
      seen.add(award.id);
      const player=award.player.trim().toUpperCase();
      if(award.type==='thursday_champion')counts[player]=(counts[player]||0)+1;
      if(award.type==='gotm_champion')monthly[player]=(monthly[player]||0)+1;
      (detail[player]||(detail[player]=[])).push(award);
    }
    for(const player of Object.keys(detail))detail[player]=window.arcadeCountableAwards(detail[player]);
    // Count only verified Daily participation days from the immutable evidence ledger.
    if(Array.isArray(data.verified_plays)){
      for(const play of data.verified_plays){
        if(!play||play.kind!=='daily'||typeof play.player!=='string'
          ||typeof play.date!=='string'||!/^20\d{2}-\d{2}-\d{2}$/.test(play.date)
          ||typeof play.event_key!=='string'||!play.event_key.startsWith('daily:'))continue;
        const player=play.player.trim().toUpperCase();
        if(!player)continue;
        (dailyDays[player]||(dailyDays[player]=new Set())).add(play.date);
      }
    }
    dailyCounts=Object.fromEntries(Object.entries(dailyDays).map(([player,days])=>[player,days.size]));
    // Dedupe by challenge day/month; wins and verified plays are not two credits.
    const tracked={thursday:{},monthly:{}};
    function track(kind,player,date){
      const normalized=String(player||'').trim().toUpperCase();
      if(!normalized||typeof date!=='string')return;
      const key=kind==='monthly'?date.slice(0,7):date;
      if(!/^20\d{2}-\d{2}(-\d{2})?$/.test(key))return;
      (tracked[kind][normalized]||(tracked[kind][normalized]=new Set())).add(key);
    }
    for(const award of data.awards){
      if(!award||typeof award.player!=='string')continue;
      if(award.type==='thursday_champion')track('thursday',award.player,award.date);
      if(award.type==='gotm_champion')track('monthly',award.player,award.event_month||award.date);
    }
    if(Array.isArray(data.verified_plays))for(const play of data.verified_plays){
      if(!play||typeof play.player!=='string')continue;
      if(play.kind==='thursday')track('thursday',play.player,play.date);
      if(play.kind==='monthly')track('monthly',play.player,play.event_month||play.date);
    }
    challengeCounts=Object.fromEntries(Object.entries(tracked).map(([kind,people])=>[
      kind,Object.fromEntries(Object.entries(people).map(([player,dates])=>[player,dates.size]))
    ]));
    for(const earned of Object.values(detail))earned.sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
    victories=counts;gotmWins=monthly;verifiedAwards=detail;
    featured();if(!dialog.hidden)showPlayer(selected);
  }catch(_){/* Preserve previous verified results if network is unavailable. */}}
  setInterval(()=>{if(!dialog.hidden&&!document.hidden)void refreshProfilePerformance?.();},60000);
  document.addEventListener('visibilitychange',()=>{if(!dialog.hidden&&!document.hidden)void refreshProfilePerformance?.();});
  window.addEventListener('arcade-guy-night-badges-changed',()=>{if(!dialog.hidden&&!document.hidden)void refreshProfilePerformance?.();});
  const winsPoll=window.arcadeVisiblePoll(refreshWins,10*60*1000);
  window.addEventListener('arcade-trivia-awards-changed',winsPoll.refresh);
  window.addEventListener('arcade-guy-night-badges-changed',winsPoll.refresh);
  // Recheck the permanent verified-awards ledger when players return to the app.
  // This refresh never writes trophies or triggers push notifications.
  setInterval(()=>{if(!document.hidden)featured();},60*1000);
})();

const reset=document.querySelector('#reset');reset.addEventListener('click',()=>window.scrollTo({top:0,behavior:'smooth'}));let deferredPrompt;window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();deferredPrompt=event;(()=>{const install=document.querySelector('#install');if(install)install.hidden=false})()});document.querySelector('#install')?.addEventListener('click',async()=>{if(!deferredPrompt)return;deferredPrompt.prompt();await deferredPrompt.userChoice;deferredPrompt=null;const install=document.querySelector('#install');if(install)install.hidden=true});if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
const leadersDialog=document.querySelector('#leaders-dialog'),leadersOpen=document.querySelector('#leaders-open'),leadersClose=document.querySelector('#leaders-close'),leadersAll=document.querySelector('#leaders-all');
let lastLeadersFocus=null;
// Overall Leaders: read the existing public reputation RPCs only while the dialog is open.
const leaderboardBadgeMeta={chicken:['🐔','The Chicken'],ghost:['👻','The Ghost'],warrior:['🛡️','Valiant Warrior'],gladiator:['⚔️','The Gladiator'],honorless:['🐕','The Honorless Dog'],...guyNightBadgeMeta};
let leaderboardPerformance=new Map();
let leaderboardBadgeRows=[],leaderboardDogRows=[],leaderboardGuyNightRows=[],leaderboardBadgeRequest=0,leaderboardBadgeExpiry=null;
function renderLeaderboardBadges(){
  clearTimeout(leaderboardBadgeExpiry);
  const now=Date.now(),byPlayer=new Map();
  let nextExpiry=Infinity;
  const add=(player,type)=>{
    const key=String(player||'').trim().toUpperCase();
    if(!key||!Object.hasOwn(leaderboardBadgeMeta,type)&&!Object.hasOwn(window.arcadePerformanceBadgeMeta||{},type))return;
    if(!byPlayer.has(key))byPlayer.set(key,new Set());
    byPlayer.get(key).add(type);
  };
  for(const b of leaderboardBadgeRows){
    const expiry=Date.parse(b.expires_at);
    if(expiry>now&&Object.hasOwn(leaderboardBadgeMeta,b.badge)){
      add(b.player,b.badge);nextExpiry=Math.min(nextExpiry,expiry);
    }
  }
  for(const d of leaderboardDogRows)if(d.active===true)add(d.player,'honorless');
  for(const b of leaderboardGuyNightRows)add(b.player,b.badge);
  for(const [player,badges] of leaderboardPerformance)for(const badge of badges)add(player,badge);
  for(const group of leadersAll.querySelectorAll('[data-leader-badge-player]')){
    group.replaceChildren();
    for(const type of byPlayer.get(group.dataset.leaderBadgePlayer)||[]){
      const [icon,label]=leaderboardBadgeMeta[type]||window.arcadePerformanceBadgeMeta[type],badge=document.createElement('b');
      badge.className='leaders-current-badge';renderBadgeIcon(badge,type,icon,26);
      badge.title=label;badge.setAttribute('role','img');badge.setAttribute('aria-label',label);
      group.append(badge);
    }
    group.hidden=!group.childElementCount;
  }
  if(!leadersDialog.hidden&&Number.isFinite(nextExpiry)){
    leaderboardBadgeExpiry=setTimeout(renderLeaderboardBadges,Math.min(2147483647,Math.max(1,nextExpiry-now)));
  }
}
async function refreshLeaderboardBadges(){
  if(leadersDialog.hidden||document.hidden)return;
  const request=++leaderboardBadgeRequest;
  const read=async rpc=>{
    const r=await fetch('https://jrqzwlowxofnyqpmjgkg.supabase.co/rest/v1/rpc/'+rpc,
      {method:'POST',headers:{apikey:'sb_publishable_AYOK3FB6Kw0Oun_Sugq1wQ_brAZ3VRi','Content-Type':'application/json'},body:'{}',cache:'no-store'});
    if(!r.ok)throw Error('Badge lookup unavailable');
    const rows=await r.json();
    if(!Array.isArray(rows))throw Error('Invalid badge response');
    return rows.filter(x=>x&&typeof x==='object');
  };
  const [duels,dogs,performance,guyNight]=await Promise.allSettled([read('arcade_duel_active_badges'),read('arcade_honorless_dog_players'),window.arcadeFetchPerformanceBadges?.(),readGuyNightBadges()]);
  if(request!==leaderboardBadgeRequest||leadersDialog.hidden)return;
  leaderboardBadgeRows=duels.status==='fulfilled'?duels.value:[];
  leaderboardDogRows=dogs.status==='fulfilled'?dogs.value:[];
  leaderboardGuyNightRows=guyNight.status==='fulfilled'?guyNight.value:[];
  leaderboardPerformance=performance.status==='fulfilled'&&performance.value instanceof Map?performance.value:new Map();
  renderLeaderboardBadges();
}
setInterval(()=>{if(!leadersDialog.hidden&&!document.hidden)refreshLeaderboardBadges();},60000);
document.addEventListener('visibilitychange',()=>{if(!leadersDialog.hidden&&!document.hidden)refreshLeaderboardBadges();});
window.addEventListener('arcade-guy-night-badges-changed',()=>{if(!leadersDialog.hidden&&!document.hidden)refreshLeaderboardBadges();});

function openLeaders(){lastLeadersFocus=document.activeElement;leadersDialog.hidden=false;document.body.classList.add('leaders-dialog-open');leadersClose.focus();refreshLeaderboardBadges()}
function closeLeaders(){leadersDialog.hidden=true;leaderboardBadgeRequest++;clearTimeout(leaderboardBadgeExpiry);leaderboardBadgeRows=[];leaderboardDogRows=[];leaderboardGuyNightRows=[];leaderboardPerformance=new Map();renderLeaderboardBadges();document.body.classList.remove('leaders-dialog-open');if(lastLeadersFocus&&lastLeadersFocus.focus)lastLeadersFocus.focus()}
leadersOpen.addEventListener('click',openLeaders);leadersClose.addEventListener('click',closeLeaders);
leadersDialog.addEventListener('click',e=>{if(e.target===leadersDialog)closeLeaders()});
document.addEventListener('keydown',e=>{if(leadersDialog.hidden||!document.querySelector('#player-dialog').hidden)return;if(e.key==='Escape')closeLeaders();if(e.key==='Tab'){const items=[...leadersDialog.querySelectorAll('button:not([disabled]),a[href]')];if(!items.length)return;const first=items[0],last=items[items.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}});
(async function initLegends(){
 const panel=document.querySelector('#legend-spotlight'),controls=document.querySelector('#legend-controls'),counter=document.querySelector('#legend-counter'),source=document.querySelector('#legend-source');
 let entries=[],position=0,updatedAt=null;
  let lastManualLegendBrowse=0;
  const showcase=document.querySelector('#arcade-showcase');
  const slides=[document.querySelector('#showcase-champion'),document.querySelector('#showcase-monthly'),document.querySelector('#showcase-legends'),document.querySelector('#showcase-trophy-hunters')];
  let activePage=0, lastManualSwitch=0;
  const reducedMotion=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function switchPage(page,manual=false){
    activePage=(page+slides.length)%slides.length;
    slides.forEach((slide,i)=>{slide.hidden=i!==activePage;});
    showcase.querySelectorAll('[data-showcase-page]').forEach((dot,i)=>{
      dot.classList.toggle('is-active',i===activePage);
      if(i===activePage)dot.setAttribute('aria-current','true');else dot.removeAttribute('aria-current');
    });
    if(manual)lastManualSwitch=Date.now();
  }
  document.querySelector('#showcase-prev').addEventListener('click',()=>switchPage(activePage-1,true));
  document.querySelector('#showcase-next').addEventListener('click',()=>switchPage(activePage+1,true));
  showcase.querySelectorAll('[data-showcase-page]').forEach(dot=>dot.addEventListener('click',()=>switchPage(Number(dot.dataset.showcasePage),true)));
  let touchX=0,touchY=0;
  showcase.addEventListener('touchstart',e=>{if(e.touches.length!==1)return;touchX=e.touches[0].clientX;touchY=e.touches[0].clientY;},{passive:true});
  showcase.addEventListener('touchend',e=>{if(!e.changedTouches.length)return;const dx=e.changedTouches[0].clientX-touchX,dy=e.changedTouches[0].clientY-touchY;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.4)switchPage(activePage+(dx<0?1:-1),true);},{passive:true});
  let records=[],recordPosition=0;
  let lastManualRecordBrowse=0;
  const recordPanel=document.querySelector('#records-spotlight');
  const recordControls=document.querySelector('#records-controls');
  const recordCounter=document.querySelector('#records-counter');
  const recordSource=document.querySelector('#records-source');
  function showRecord(){
    recordPanel.replaceChildren();
    if(!records.length){const p=document.createElement('p');p.className='legend-detail';p.textContent='AWAITING FIRST VERIFIED RECORD SYNC';recordPanel.append(p);recordControls.hidden=true;return;}
    recordControls.hidden=records.length<2;
    const r=records[recordPosition];
    const fields=[['legend-kind',r.record_type==='baseline_champion'?'CURRENT #1 • HISTORY STARTED':'NEW #1 ARCADE RECORD'],['legend-headline',String(r.player).toUpperCase()],['legend-detail',String(r.game).toUpperCase()],['legend-score',window.arcadeFormatScore(r)]];
    fields.forEach(([cls,value])=>{const p=document.createElement('p');p.className=cls;p.textContent=value;recordPanel.append(p);});
    recordCounter.textContent=`${recordPosition+1} / ${records.length}`;
  }
  function moveRecord(delta){if(!records.length)return;recordPosition=(recordPosition+delta+records.length)%records.length;showRecord();}
  document.querySelector('#records-prev').addEventListener('click',()=>{lastManualRecordBrowse=Date.now();lastManualSwitch=Date.now();moveRecord(-1);});
  document.querySelector('#records-next').addEventListener('click',()=>{lastManualRecordBrowse=Date.now();lastManualSwitch=Date.now();moveRecord(1);});
  async function refreshRecords(){
    try{
      const response=await window.arcadeReadFeed('arcade-records.json');
      if(!response.ok)throw Error('Record history not yet available');
      const data=await response.json();
      const next=Array.isArray(data.records)?data.records.filter(r=>r&&typeof r.player==='string'&&typeof r.game==='string'&&Number.isFinite(Number(r.score))):[];
      const currentId=records[recordPosition]?.id;
      records=next.slice(0,10);
      const preserved=records.findIndex(r=>r.id===currentId);
      recordPosition=preserved>=0?preserved:0;
      showRecord();recordSource.textContent='PERMANENT FIRST-PLACE HISTORY • SYNCED WITH iSCORED';
    }catch(_){if(!records.length)showRecord();recordSource.textContent='AWAITING RECORD HISTORY SYNC';}
  }
  window.arcadeVisiblePoll(refreshRecords,10*60*1000);
  function easternDay(){return new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
  let championSchedule=[], allChampions=[], dailyGoldBaselines={};
  let championRenderKey=null, championMarqueeKey=null;
  async function refreshChampionSchedule(){
    try{
      const response=await fetch('./daily-champion.json?refresh='+Date.now(),{cache:'no-store'});
      if(!response.ok)throw Error('Daily champion schedule unavailable');
      const data=await response.json();
      if(Array.isArray(data.days))championSchedule=data.days.filter(d=>d&&typeof d.date==='string'&&typeof d.game_id==='string');
    }catch(_){/* Preserve last loaded schedule if a refresh fails. */}
    try{
      const r=await fetch('./daily-champion-baselines.json?refresh='+Date.now(),{cache:'no-store'});
      if(r.ok){
        const baselines=await r.json();
        if(baselines&&typeof baselines==='object'&&!Array.isArray(baselines))dailyGoldBaselines=baselines;
      }
    }catch(_){/* Keep the previous locked score when offline. */}
    updateChampion();
  }
  function updateChampion(){
    const target=document.querySelector('#champion-spotlight');if(!target)return;
    const day=championSchedule.find(d=>d.date===easternDay());
    if(!day){if(championRenderKey==='waiting'&&target.firstElementChild)return;window.arcadeShowGameMarquee?.(target,'','');const msg=document.createElement('p');msg.className='legend-detail';msg.textContent='AWAITING TODAY\'S VERIFIED CHALLENGE SYNC';target.replaceChildren(msg);championRenderKey='waiting';championMarqueeKey=null;return;}
    const champions=allChampions.length?allChampions:entries.filter(e=>e.kind==='champion');
    const matching=champions.filter(c=>String(c.game_id)===day.game_id);
    const chosen=matching[0]; // Server publishes only properly ranked champions, including ties.
    const game=chosen?.game||day.game||'FEATURED GAME';
    // Reuse iScored's own per-game logo, just like Game of the Month.
    // Current Daily selection is already public; never request tomorrow's
    // unrevealed Monthly Challenge or infer artwork from its sealed state.
    const elements=[['p','arcade-showcase-kicker','CURRENT CHAMPION'],['p','legend-detail',String(game).toUpperCase()]];
    if(chosen){elements.push(['p','legend-headline',String(chosen.player).toUpperCase()],['p','legend-score',window.arcadeFormatScore(chosen)]);}
    else elements.push(['p','legend-headline','AWAITING CURRENT VERIFIED SCORE']);
    // The live iScored leader can change during the challenge, but Daily
    // Gold eligibility is measured against the PRE-START recorded champion.
    const locked=dailyGoldBaselines[day.date];
    if(locked&&String(locked.game_id)===day.game_id&&Number.isSafeInteger(locked.starting_champion_score)&&(locked.scoring_rule||'points:descending')===window.arcadeScoreRule({game_id:day.game_id,scoring_rule:chosen?.scoring_rule})){
      elements.push(['p','legend-detail','🥇 DAILY GOLD TARGET (LOCKED BEFORE START): '+window.arcadeFormatScore({...locked,score:locked.starting_champion_score})]);
      elements.push(['p','arcade-showcase-kicker','BEAT THE LOCKED TARGET FOR DAILY GOLD!']);
    }else{
      elements.push(['p','arcade-showcase-kicker','TAKE THE CHALLENGE • VERIFIED PARTICIPATION COUNTS']);
    }
    const marqueeKey=JSON.stringify([day.game_id,game]);
    const renderKey=JSON.stringify([day.date,marqueeKey,elements]);
    const existingMarquee=championMarqueeKey===marqueeKey?target.querySelector('.arcade-game-marquee'):null;
    if(renderKey===championRenderKey&&target.firstElementChild){
      if(!existingMarquee)window.arcadeShowGameMarquee?.(target,day.game_id,game);
      return;
    }
    const nodes=elements.map(([tag,cls,value])=>{const el=document.createElement(tag);el.className=cls;el.textContent=value;return el;});
    target.replaceChildren(...(existingMarquee?[existingMarquee,...nodes]:nodes));
    championRenderKey=renderKey;championMarqueeKey=marqueeKey;
    if(!existingMarquee)window.arcadeShowGameMarquee?.(target,day.game_id,game);
  }
  window.arcadeVisiblePoll(refreshChampionSchedule,10*60*1000);

 function show(){if(!entries.length)return;const e=entries[position];panel.replaceChildren();const label=document.createElement('p');label.className='legend-kind';label.textContent=e.kind==='recent'?'RECENT SCORE':'GAME CHAMPION';const h=document.createElement('p');h.className='legend-headline';h.textContent=String(e.player).toUpperCase();const g=document.createElement('p');g.className='legend-detail';g.textContent=String(e.game).toUpperCase();const sc=document.createElement('p');sc.className='legend-score';sc.textContent=window.arcadeFormatScore(e);panel.append(label,h,g,sc);counter.textContent=`${position+1} / ${entries.length}`;}
 function move(delta){position=(position+delta+entries.length)%entries.length;show()}
 document.querySelector('#legend-prev').addEventListener('click',()=>{lastManualLegendBrowse=Date.now();lastManualSwitch=Date.now();move(-1);});document.querySelector('#legend-next').addEventListener('click',()=>{lastManualLegendBrowse=Date.now();lastManualSwitch=Date.now();move(1);});
 async function refresh(){try{await arcadeScoringReady;const response=await window.arcadeReadFeed('legends.json');if(!response.ok)throw Error('Unavailable');const data=await response.json();const next=Array.isArray(data.entries)?data.entries.filter(e=>e&&typeof e.player==='string'&&typeof e.game==='string'&&Number.isFinite(Number(e.score))):[];if(!next.length){source.textContent='AWAITING FIRST LIVE SCORE SYNC — SEE iSCORED FOR RECORDS';return}entries=next;allChampions=Array.isArray(data.champions)?data.champions.filter(c=>c&&typeof c.game_id==='string'&&typeof c.player==='string'&&Number.isFinite(Number(c.score))):[];position=Math.min(position,entries.length-1);controls.hidden=entries.length<2;updatedAt=data.updated_at;updateChampion();source.textContent=updatedAt?'SCORES SYNCED '+new Date(updatedAt).toLocaleString():'VERIFIED iSCORED SCORE FEED';show();const rankings=document.querySelector('#papa-standings');if(rankings){rankings.replaceChildren();const allStandings=Array.isArray(data.standings)?data.standings.filter(r=>r&&typeof r.player==='string'&&Number.isFinite(Number(r.points))):[];const standings=allStandings.slice(0,5);window.arcadeSetPlayers?.(allStandings);leadersAll.replaceChildren();allStandings.forEach((r,i)=>{const row=document.createElement('div');row.className='leaders-full-row';const name=document.createElement('button');name.type='button';name.className='player-name-link';name.textContent=`${i+1}. ${r.player.toUpperCase()}`;name.addEventListener('click',()=>{closeLeaders();window.arcadeOpenPlayer?.(r.player);});const pts=document.createElement('span');pts.textContent=`${Number(r.points).toLocaleString('en-US')} PTS`;const identity=document.createElement('div');identity.className='leaders-player-identity';const badges=document.createElement('div');badges.className='leaders-current-badges';badges.dataset.leaderBadgePlayer=String(r.player).trim().toUpperCase();badges.hidden=true;identity.append(name,badges);row.append(identity,pts);leadersAll.append(row)});renderLeaderboardBadges();standings.forEach((r,i)=>{const line=document.createElement('div');line.className='papa-row';line.innerHTML='';const playerLink=document.createElement('button');playerLink.type='button';playerLink.className='player-name-link';playerLink.textContent=`${i+1}. ${String(r.player).toUpperCase()}`;playerLink.addEventListener('click',()=>window.arcadeOpenPlayer?.(r.player));line.append(playerLink,document.createTextNode(` — ${Number(r.points).toLocaleString()} PTS`));rankings.append(line)});document.querySelector('#papa-section').hidden=!standings.length;leadersOpen.disabled=!standings.length;}}
 catch(err){source.textContent=entries.length?'PREVIOUSLY SYNCED SCORES — LIVE UPDATE UNAVAILABLE':'SCORE FEED UNAVAILABLE — OPEN iSCORED FOR SCORES';}}
 await window.arcadeVisiblePoll(refresh,10*60*1000).initial;setInterval(()=>{if(!document.hidden&&activePage===2&&entries.length>1&&!reducedMotion()&&Date.now()-lastManualLegendBrowse>=30000)move(1)},8000);
  setInterval(()=>{if(!document.hidden)updateChampion();},60*1000);
  setInterval(()=>{if(!document.hidden&&!document.body.classList.contains('deck-showcase-visible')&&!reducedMotion()&&Date.now()-lastManualSwitch>=30000)switchPage(activePage+1);},10000);
})();

// Medal posts are now rendered by the unified Legends Hub activity list.

/* Medal Club social reactions. All writes go through the secured Edge Function. */
const ARCADE_SOCIAL = Object.freeze({
  base: 'https://jrqzwlowxofnyqpmjgkg.supabase.co/functions/v1',
  anon: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpycXp3bG93eG9mbnlxcG1qZ2tnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQzMTc2MDYsImV4cCI6MjEwOTg5MzYwNn0.hASh2oQMBrPU7JqEEgKHiB5XYng65-1U_0Ot02PsGyI',
  siteKey: '0x4AAAAAAF7pNMnGbksEUOCw'
});
const ARCADE_CHOICES = [
  ['heart','❤️','LOVE IT'], ['invader','👾','LIKE IT'],
  ['joystick','🕹️','GREAT PLAY'], ['gamepad','🎮','GAME ON!'],
  ['quarter','🪙','GIVE PROPS'], ['trophy','🏆','LEGENDARY'],
  ['poop','💩','DISLIKE'], ['angry','😡','SALTY!']
];
let arcadeSocialDialog = null;
let arcadeSocialWidgetId = null;
let arcadeSocialToken = '';
let arcadeSocialCurrent = null;
let arcadeSocialChoice = 'heart';
let arcadeSocialLastFocus = null;
function arcadeDeviceToken() {
  const k='big-daddys-arcade-device-token-v1';
  try {
    let value=localStorage.getItem(k);
    if(value && /^[a-f0-9]{64}$/.test(value))return value;
    const bytes=new Uint8Array(32);crypto.getRandomValues(bytes);
    value=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
    localStorage.setItem(k,value);return value;
  } catch (_) { throw new Error('Device storage unavailable. Enable browser storage to react.'); }
}
function arcadeAttachReactions(card, achievement, lazy=false) {
  const scoreId=Number(achievement.id);
  if(!Number.isSafeInteger(scoreId)||scoreId<=0)return;
  const wrap=document.createElement('div');wrap.className='arcade-reaction-entry';
  const button=document.createElement('button');button.type='button';button.className='arcade-reaction-trigger';
  button.textContent='❤️ GIVE PROPS';button.setAttribute('aria-label','React to '+achievement.player+' on '+achievement.game);
  const totals=document.createElement('div');totals.className='arcade-reaction-totals';
  totals.setAttribute('aria-label','Public reaction totals');
  totals.dataset.scoreId=String(scoreId);
  wrap.append(button,totals);(lazy?card:card.children[1]).append(wrap);
  if(lazy&&arcadeMedalSocialObserver)arcadeMedalSocialObserver.observe(card);
  else queueMicrotask(()=>arcadeLoadReactionTotals(scoreId,totals));

  let pressTimer=null,wasLong=false,downX=0,downY=0;
  button.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    wasLong=false;downX=e.clientX;downY=e.clientY;
    pressTimer=setTimeout(()=>{pressTimer=null;wasLong=true;arcadeOpenSocial(scoreId,achievement,button,true);},550);
  });
  button.addEventListener('pointermove',e=>{if(Math.hypot(e.clientX-downX,e.clientY-downY)>15){clearTimeout(pressTimer);pressTimer=null;}});
  ['pointerup','pointercancel','pointerleave'].forEach(type=>button.addEventListener(type,()=>{clearTimeout(pressTimer);pressTimer=null;}));
  button.addEventListener('click',()=>{if(wasLong){wasLong=false;return;}arcadeOpenSocial(scoreId,achievement,button,false);});
  button.addEventListener('contextmenu',e=>e.preventDefault());
}
async function arcadeLoadReactionTotals(scoreId, target) {
  if(!target?.isConnected)return;
  try {
    const response=await fetch(ARCADE_SOCIAL.base+'/social-arcade?score_id='+scoreId,{
      headers:{apikey:ARCADE_SOCIAL.anon,Authorization:'Bearer '+ARCADE_SOCIAL.anon},
      cache:'no-store'
    });
    if(!response.ok)throw Error('Unable to load reactions');
    const data=await response.json();
    if(!target.isConnected)return;
     arcadeRenderTrashTalk(target.closest('.medal-card'),data.comments,scoreId);
     target.replaceChildren();
    for(const [id,emoji,label] of ARCADE_CHOICES){
      const count=Number(data?.reactions?.[id]||0);
      if(!Number.isFinite(count)||count<=0)continue;
      const item=document.createElement('span');item.className='arcade-reaction-count';
      item.textContent=emoji+' '+count;item.title=label+': '+count;
      item.setAttribute('aria-label',label+': '+count);
      target.append(item);
    }
    const compact=target.closest('.arcade-medal-compact');if(compact)target.parentElement.hidden=!target.children.length;
  }catch(_){
    if(target.isConnected){
      target.setAttribute('title','Reaction totals temporarily unavailable');
      // A failed Supabase request must never leave Medal Club comments saying LOADING forever.
      arcadeRenderTrashTalk(target.closest('.medal-card'),null,scoreId);
    }
  }
}
function arcadeRefreshReactionTotals(scoreId){
  document.querySelectorAll('.medal-card').forEach(card=>{
    const target=card.querySelector('.arcade-reaction-totals');
    if(target&&Number(target.dataset.scoreId)===scoreId)arcadeLoadReactionTotals(scoreId,target);
  });
}
function arcadeBuildSocialDialog() {
  if(arcadeSocialDialog)return arcadeSocialDialog;
  const dialog=document.createElement('div');dialog.id='arcade-social-overlay';dialog.className='arcade-social-overlay';dialog.hidden=true;
  dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');dialog.setAttribute('aria-label','Arcade reactions');
  dialog.innerHTML=`<div class="arcade-social-panel">
    <button type="button" id="arcade-social-close" class="arcade-social-close" aria-label="Close reactions">✕</button>
    <h2>👾 GIVE PROPS!</h2><p id="arcade-social-heading"></p>
    <div id="arcade-social-choices" class="arcade-social-choices"></div>
    <label class="arcade-social-label" for="arcade-social-initials">YOUR INITIALS (1–3)</label>
    <input id="arcade-social-initials" maxlength="3" autocomplete="off" placeholder="DON" aria-label="Your arcade initials">
    <div id="arcade-social-captcha" class="arcade-social-captcha"></div>
    <p id="arcade-social-status" class="arcade-social-status" role="status" aria-live="polite"></p>
    <div class="arcade-social-actions"><button type="button" id="arcade-social-save">🪙 SEND REACTION</button>
    <button type="button" id="arcade-social-remove">UNDO MY REACTION</button></div>
    <p class="arcade-social-small">One reaction per device per score. Change or undo anytime.</p>
  </div>`;
  document.body.append(dialog);
  dialog.querySelector('#arcade-social-close').addEventListener('click',arcadeCloseSocial);
  dialog.addEventListener('click',e=>{if(e.target===dialog)arcadeCloseSocial();});
  document.addEventListener('keydown',e=>{if(dialog.hidden)return;if(e.key==='Escape')arcadeCloseSocial();if(e.key==='Tab'){
    const els=[...dialog.querySelectorAll('button:not([disabled]),input:not([disabled])')].filter(el=>el.offsetParent!==null);
    if(!els.length)return;const first=els[0],last=els[els.length-1];
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  }});
  dialog.querySelector('#arcade-social-initials').addEventListener('input',e=>{e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9 ]/g,'').slice(0,3);});
  dialog.querySelector('#arcade-social-save').addEventListener('click',()=>arcadeSendSocial(false));
  dialog.querySelector('#arcade-social-remove').addEventListener('click',()=>arcadeSendSocial(true));
  arcadeSocialDialog=dialog;return dialog;
}
function arcadeSocialStatus(message) {document.getElementById('arcade-social-status').textContent=message;}
function arcadeSetChoice(choice) {
  arcadeSocialChoice=choice;
  document.querySelectorAll('.arcade-social-choice').forEach(b=>{
    const selected=b.dataset.choice===choice;b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected));
  });
}
async function arcadeOpenSocial(scoreId,achievement,trigger,showAll) {
  const dialog=arcadeBuildSocialDialog();arcadeSocialLastFocus=trigger;
  arcadeSocialCurrent={scoreId,achievement};arcadeSocialToken='';arcadeSocialWidgetId=null;
  dialog.querySelector('#arcade-social-heading').textContent=achievement.player.toUpperCase()+' • '+achievement.game+' • '+window.arcadeFormatScore(achievement);
  const choices=dialog.querySelector('#arcade-social-choices');choices.replaceChildren();
  ARCADE_CHOICES.forEach(([id,emoji,label])=>{
    const b=document.createElement('button');b.type='button';b.className='arcade-social-choice';b.dataset.choice=id;
    b.textContent=emoji+' '+label;b.addEventListener('click',()=>arcadeSetChoice(id));choices.append(b);
  });
  arcadeSetChoice('heart');
  const initials=dialog.querySelector('#arcade-social-initials');
  try{initials.value=localStorage.getItem('big-daddys-arcade-reaction-initials')||'';}catch(_){initials.value='';}
  dialog.hidden=false;document.body.classList.add('arcade-social-open');
  arcadeSocialStatus(showAll?'Choose a reaction, enter your initials, and complete verification.':'LOVE IT is selected. You can choose any other reaction.');
  dialog.querySelector('#arcade-social-close').focus();
  const captcha=dialog.querySelector('#arcade-social-captcha');captcha.replaceChildren();
  const start=Date.now();
  const wait=()=>{
    if(dialog.hidden||arcadeSocialCurrent?.scoreId!==scoreId)return;
    if(window.turnstile?.render){
      try{arcadeSocialWidgetId=window.turnstile.render(captcha,{
        sitekey:ARCADE_SOCIAL.siteKey,
        callback:token=>{arcadeSocialToken=token;arcadeSocialStatus('Verification complete. Ready to send!');},
        'expired-callback':()=>{arcadeSocialToken='';arcadeSocialStatus('Verification expired. Complete it again.');},
        'error-callback':()=>{arcadeSocialToken='';arcadeSocialStatus('Verification could not load. Please retry.');}
      });}catch(_){arcadeSocialStatus('Could not load verification. Please reopen reactions.');}
    }else if(Date.now()-start<12000){setTimeout(wait,250);}
    else arcadeSocialStatus('Cloudflare verification did not load. Check your connection.');
  };wait();
  // Read-only count lookup; errors do not prevent posting.
  try{
    const response=await fetch(ARCADE_SOCIAL.base+'/social-arcade?score_id='+scoreId,{
      headers:{apikey:ARCADE_SOCIAL.anon,Authorization:'Bearer '+ARCADE_SOCIAL.anon}
    });
    if(!response.ok)return;const data=await response.json();
    if(dialog.hidden||arcadeSocialCurrent?.scoreId!==scoreId)return;
    if(data?.reactions){choices.querySelectorAll('button').forEach(b=>{
      const count=Number(data.reactions[b.dataset.choice]||0);
      if(count>0)b.textContent+=' ('+count+')';
    });}
  }catch(_){}
}
function arcadeCloseSocial() {
  if(!arcadeSocialDialog)return;
  arcadeSocialDialog.hidden=true;document.body.classList.remove('arcade-social-open');
  if(arcadeSocialWidgetId!==null&&window.turnstile?.remove){try{window.turnstile.remove(arcadeSocialWidgetId);}catch(_){}}
  arcadeSocialWidgetId=null;arcadeSocialToken='';arcadeSocialCurrent=null;
  if(arcadeSocialLastFocus?.isConnected)arcadeSocialLastFocus.focus();
}
async function arcadeSendSocial(remove) {
  const current=arcadeSocialCurrent;if(!current)return;
  const initials=document.getElementById('arcade-social-initials').value.toUpperCase();
  if(!/^[A-Z0-9 ]{1,3}$/.test(initials)||!initials.trim()){arcadeSocialStatus('Enter 1–3 arcade initials.');return;}
  if(!arcadeSocialToken){arcadeSocialStatus('Complete the Cloudflare verification first.');return;}
  const save=document.getElementById('arcade-social-save'),undo=document.getElementById('arcade-social-remove');
  save.disabled=true;undo.disabled=true;arcadeSocialStatus('Sending to the arcade…');
  try{
    const device=arcadeDeviceToken();
    const response=await fetch(ARCADE_SOCIAL.base+'/social-arcade-write',{
      method:'POST',headers:{'Content-Type':'application/json',apikey:ARCADE_SOCIAL.anon,Authorization:'Bearer '+ARCADE_SOCIAL.anon},
      body:JSON.stringify({score_id:current.scoreId,player_initials:initials,device_token:device,
        reaction:remove?null:arcadeSocialChoice,turnstile_token:arcadeSocialToken})
    });
    const data=await response.json().catch(()=>({}));
    if(!response.ok||data.success!==true)throw Error(data.error||'Reaction could not be saved.');
    try{localStorage.setItem('big-daddys-arcade-reaction-initials',initials);}catch(_){}
    arcadeSocialStatus(remove?'Reaction removed!':'Reaction saved! 🏆');
    arcadeRefreshReactionTotals(current.scoreId);window.dispatchEvent(new Event('arcade-hub-social-changed'));
    if(!remove&&arcadeSocialLastFocus?.isConnected)arcadeSocialLastFocus.textContent='❤️ REACTED!';
    setTimeout(()=>{if(arcadeSocialCurrent===current)arcadeCloseSocial();},900);
  }catch(e){arcadeSocialStatus(e.message||'Unable to save. Try again.');}
  finally{
    arcadeSocialToken='';save.disabled=false;undo.disabled=false;
    if(arcadeSocialWidgetId!==null&&window.turnstile?.reset){try{window.turnstile.reset(arcadeSocialWidgetId);}catch(_){}}
  }
}


/* TRASH TALK — additive Medal Club comments. GIVE PROPS remains unchanged. */
const ARCADE_TRASH_INITIALS_KEY='big-daddys-arcade-reaction-initials';
const ARCADE_TRASH_OWNED_KEY='big-daddys-arcade-owned-comments-v1';
let arcadeTrashDialog=null,arcadeTrashWidget=null,arcadeTrashCaptcha='',arcadeTrashCurrent=null,arcadeTrashLastFocus=null;
function arcadeTrashOwned(){try{const ids=JSON.parse(localStorage.getItem(ARCADE_TRASH_OWNED_KEY)||'[]');return Array.isArray(ids)?ids.filter(Number.isSafeInteger):[];}catch(_){return [];}}
function arcadeTrashSaveOwned(ids){try{localStorage.setItem(ARCADE_TRASH_OWNED_KEY,JSON.stringify([...new Set(ids)].slice(-500)));}catch(_){}}
function arcadeAttachTrashTalk(card,achievement,lazy=false){
 const scoreId=Number(achievement.id);if(!Number.isSafeInteger(scoreId)||scoreId<=0)return;
 const wrap=document.createElement('section');wrap.className='arcade-trash';wrap.dataset.scoreId=String(scoreId);
 const title=document.createElement('div');title.className='arcade-trash-title';title.textContent='💬 SAY SOMETHING';
 const entries=document.createElement('div');entries.className='arcade-trash-entries';entries.textContent='LOADING TRASH TALK…';
 const actions=document.createElement('div');actions.className='arcade-trash-actions';
 const more=document.createElement('button');more.type='button';more.className='arcade-trash-more';more.hidden=true;more.textContent='VIEW ALL COMMENTS';
 const add=document.createElement('button');add.type='button';add.className='arcade-trash-add';add.textContent='💬 SAY SOMETHING';
 more.addEventListener('click',()=>{wrap.classList.toggle('arcade-trash-expanded');more.textContent=wrap.classList.contains('arcade-trash-expanded')?'SHOW LESS':'VIEW ALL COMMENTS';});
 add.addEventListener('click',()=>arcadeOpenTrash(scoreId,achievement,add,null));
 actions.append(more,add);wrap.append(title,entries,actions);(lazy?card:card.children[1]).append(wrap);
}
function arcadeRenderTrashTalk(card,comments,scoreId){
 const wrap=card?.querySelector('.arcade-trash');if(!wrap||Number(wrap.dataset.scoreId)!==scoreId)return;
 const entries=wrap.querySelector('.arcade-trash-entries'),more=wrap.querySelector('.arcade-trash-more'),compact=card.classList.contains('arcade-medal-compact');entries.replaceChildren();
 if(!Array.isArray(comments)){entries.textContent='COMMENTS TEMPORARILY UNAVAILABLE';more.hidden=true;if(compact){wrap.hidden=false;more.parentElement.hidden=true;}return;}
 const owned=new Set(arcadeTrashOwned());
 if(!comments.length&&!compact){const empty=document.createElement('p');empty.className='arcade-trash-empty';empty.textContent='NO TRASH TALK YET. START THE RIVALRY!';entries.append(empty);}
 comments.forEach((comment,index)=>{
  if(!comment||!Number.isSafeInteger(Number(comment.id))||typeof comment.message!=='string')return;
  const row=document.createElement('div');row.className='arcade-trash-comment';if(index>=2)row.classList.add('arcade-trash-extra');
  const name=document.createElement('strong');name.textContent=String(comment.player_initials||'???').slice(0,3);
  const msg=document.createElement('span');msg.className='arcade-trash-message';msg.textContent=comment.message;
  row.append(name,msg);
  if(owned.has(Number(comment.id))){const del=document.createElement('button');del.type='button';del.className='arcade-trash-delete';del.textContent='DELETE';del.setAttribute('aria-label','Delete your comment');del.addEventListener('click',()=>arcadeOpenTrash(scoreId,null,del,Number(comment.id)));row.append(del);}
  entries.append(row);
 });
 more.hidden=comments.length<=2;if(more.hidden)wrap.classList.remove('arcade-trash-expanded');
 if(compact){wrap.hidden=!entries.children.length;more.parentElement.hidden=more.hidden;}
 more.textContent=wrap.classList.contains('arcade-trash-expanded')?'SHOW LESS':'VIEW ALL COMMENTS ('+comments.length+')';
}
function arcadeBuildTrashDialog(){
 if(arcadeTrashDialog)return arcadeTrashDialog;
 const overlay=document.createElement('div');overlay.className='arcade-social-overlay';overlay.id='arcade-trash-overlay';overlay.hidden=true;overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label','Trash Talk');
 overlay.innerHTML=`<div class="arcade-social-panel arcade-trash-panel"><button type="button" class="arcade-social-close" id="arcade-trash-close" aria-label="Close Trash Talk">✕</button><h2>💬 TRASH TALK</h2><p id="arcade-trash-heading"></p><div id="arcade-trash-post-fields"><label class="arcade-social-label" for="arcade-trash-initials">YOUR INITIALS (1–3)</label><input id="arcade-trash-initials" maxlength="3" autocomplete="off" placeholder="DON"><label class="arcade-social-label" for="arcade-trash-message">YOUR TRASH TALK (160 CHARACTERS MAX)</label><textarea id="arcade-trash-message" maxlength="160" rows="4" placeholder="Bring your best arcade banter!"></textarea><div id="arcade-trash-counter">0 / 160</div></div><p id="arcade-trash-delete-prompt" hidden>Delete this comment from this device?</p><div id="arcade-trash-captcha" class="arcade-social-captcha"></div><p id="arcade-trash-status" class="arcade-social-status" role="status" aria-live="polite"></p><div class="arcade-social-actions"><button type="button" id="arcade-trash-submit">POST TRASH TALK</button><button type="button" id="arcade-trash-cancel">CANCEL</button></div><p class="arcade-social-small">Keep it friendly. Maximum 160 characters. You can delete comments from the device that posted them.</p></div>`;
 document.body.append(overlay);overlay.querySelector('#arcade-trash-close').addEventListener('click',arcadeCloseTrash);overlay.querySelector('#arcade-trash-cancel').addEventListener('click',arcadeCloseTrash);overlay.addEventListener('click',e=>{if(e.target===overlay)arcadeCloseTrash();});
 overlay.querySelector('#arcade-trash-initials').addEventListener('input',e=>{e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9 ]/g,'').slice(0,3);});
 overlay.querySelector('#arcade-trash-message').addEventListener('input',e=>{overlay.querySelector('#arcade-trash-counter').textContent=e.target.value.length+' / 160';});
 overlay.querySelector('#arcade-trash-submit').addEventListener('click',arcadeSubmitTrash);
 overlay.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();arcadeCloseTrash();}if(e.key!=='Tab')return;const els=[...overlay.querySelectorAll('button:not([disabled]),input:not([disabled]),textarea:not([disabled])')].filter(el=>el.getClientRects().length);if(!els.length)return;const first=els[0],last=els[els.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}});
 arcadeTrashDialog=overlay;return overlay;
}
function arcadeTrashStatus(msg){const el=arcadeTrashDialog?.querySelector('#arcade-trash-status');if(el)el.textContent=msg;}
function arcadeOpenTrash(scoreId,achievement,trigger,commentId){
 const overlay=arcadeBuildTrashDialog();arcadeTrashCurrent={scoreId,commentId};arcadeTrashLastFocus=trigger;arcadeTrashCaptcha='';arcadeTrashWidget=null;
 const deleting=Number.isSafeInteger(commentId);overlay.querySelector('#arcade-trash-post-fields').hidden=deleting;overlay.querySelector('#arcade-trash-delete-prompt').hidden=!deleting;
 overlay.querySelector('#arcade-trash-submit').textContent=deleting?'DELETE MY COMMENT':'POST TRASH TALK';overlay.querySelector('#arcade-trash-submit').disabled=false;
 overlay.querySelector('#arcade-trash-heading').textContent=achievement?achievement.player.toUpperCase()+' • '+achievement.game:'REMOVE YOUR TRASH TALK';
 const initials=overlay.querySelector('#arcade-trash-initials');try{initials.value=localStorage.getItem(ARCADE_TRASH_INITIALS_KEY)||'';}catch(_){initials.value='';}
 overlay.querySelector('#arcade-trash-message').value='';overlay.querySelector('#arcade-trash-counter').textContent='0 / 160';
 overlay.hidden=false;document.body.classList.add('arcade-social-open');overlay.querySelector('#arcade-trash-close').focus();arcadeTrashStatus('Complete Cloudflare verification to continue.');
 const captcha=overlay.querySelector('#arcade-trash-captcha');captcha.replaceChildren();const started=Date.now();
 const wait=()=>{if(overlay.hidden||arcadeTrashCurrent?.scoreId!==scoreId||arcadeTrashCurrent?.commentId!==commentId)return;
  if(window.turnstile?.render){try{arcadeTrashWidget=window.turnstile.render(captcha,{sitekey:ARCADE_SOCIAL.siteKey,callback:token=>{arcadeTrashCaptcha=token;arcadeTrashStatus('Verification complete. Ready!');},'expired-callback':()=>{arcadeTrashCaptcha='';arcadeTrashStatus('Verification expired. Please retry.');},'error-callback':()=>{arcadeTrashCaptcha='';arcadeTrashStatus('Verification failed. Please retry.');}});}catch(_){arcadeTrashStatus('Could not load verification. Reopen Trash Talk.');}}
  else if(Date.now()-started<12000)setTimeout(wait,250);else arcadeTrashStatus('Cloudflare verification did not load.');};wait();
}
function arcadeCloseTrash(){if(!arcadeTrashDialog)return;arcadeTrashDialog.hidden=true;document.body.classList.remove('arcade-social-open');if(arcadeTrashWidget!==null&&window.turnstile?.remove){try{window.turnstile.remove(arcadeTrashWidget);}catch(_){}}arcadeTrashWidget=null;arcadeTrashCaptcha='';arcadeTrashCurrent=null;if(arcadeTrashLastFocus?.isConnected)arcadeTrashLastFocus.focus();}
async function arcadeSubmitTrash(){
 const current=arcadeTrashCurrent;if(!current)return;const deleting=Number.isSafeInteger(current.commentId);
 const initials=arcadeTrashDialog.querySelector('#arcade-trash-initials').value.toUpperCase().trim(),message=arcadeTrashDialog.querySelector('#arcade-trash-message').value.trim();
 if(!deleting&&(!/^[A-Z0-9 ]{1,3}$/.test(initials)||!initials.trim())){arcadeTrashStatus('Enter 1–3 arcade initials.');return;}
 if(!deleting&&(!message||message.length>160)){arcadeTrashStatus('Enter 1–160 characters of Trash Talk.');return;}
 if(!arcadeTrashCaptcha){arcadeTrashStatus('Complete Cloudflare verification first.');return;}
 const submit=arcadeTrashDialog.querySelector('#arcade-trash-submit');submit.disabled=true;arcadeTrashStatus(deleting?'Deleting comment…':'Posting Trash Talk…');
 try{
  const body={action:deleting?'delete':'post',score_id:current.scoreId,device_token:arcadeDeviceToken(),turnstile_token:arcadeTrashCaptcha};
  if(deleting)body.comment_id=current.commentId;else{body.player_initials=initials;body.message=message;}
  const response=await fetch(ARCADE_SOCIAL.base+'/social-arcade-comments-write',{method:'POST',headers:{'Content-Type':'application/json',apikey:ARCADE_SOCIAL.anon,Authorization:'Bearer '+ARCADE_SOCIAL.anon},body:JSON.stringify(body)});
  const data=await response.json().catch(()=>({}));if(!response.ok||data.success!==true)throw Error(data.error||'Unable to save Trash Talk.');
  const owned=arcadeTrashOwned();if(deleting)arcadeTrashSaveOwned(owned.filter(id=>id!==current.commentId));else{arcadeTrashSaveOwned([...owned,Number(data.comment_id)]);try{localStorage.setItem(ARCADE_TRASH_INITIALS_KEY,initials);}catch(_){}}
  arcadeTrashStatus(deleting?'Comment deleted!':'Trash Talk posted! 👾');arcadeRefreshReactionTotals(current.scoreId);window.dispatchEvent(new Event('arcade-hub-social-changed'));
  setTimeout(()=>{if(arcadeTrashCurrent===current)arcadeCloseTrash();},850);
 }catch(e){arcadeTrashStatus(e.message||'Unable to save Trash Talk.');}
 finally{arcadeTrashCaptcha='';submit.disabled=false;if(arcadeTrashWidget!==null&&window.turnstile?.reset){try{window.turnstile.reset(arcadeTrashWidget);}catch(_){}}}
}

// Only fetch visible medal threads: opening the unified Hub must not make 80 requests.
const arcadeMedalSocialObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
 for(const entry of entries)if(entry.isIntersecting){arcadeMedalSocialObserver.unobserve(entry.target);const totals=entry.target.querySelector('.arcade-reaction-totals');if(totals)arcadeLoadReactionTotals(Number(totals.dataset.scoreId),totals);}
},{rootMargin:'180px'}):null;
window.arcadeAttachMedalSocial=(card,achievement)=>{
 if(!Number.isSafeInteger(Number(achievement.id))||Number(achievement.id)<=0)return;
 card.classList.add('medal-card','arcade-medal-compact');card.dataset.notificationScore=String(achievement.id);
 arcadeAttachReactions(card,achievement,true);arcadeAttachTrashTalk(card,achievement,true);
 // Retain the original score-specific buttons, listeners and database thread, but use
 // the same two-column action row as verified challenge and news cards.
 const reactions=card.querySelector('.arcade-reaction-entry'),trash=card.querySelector('.arcade-trash');
 const props=reactions.querySelector('.arcade-reaction-trigger'),say=trash.querySelector('.arcade-trash-add');
 const row=document.createElement('div');row.className='mom-thread-actions arcade-medal-actions';
 props.classList.add('mom-props');say.classList.add('mom-say');row.append(props,say);
 reactions.before(row);reactions.hidden=true;trash.hidden=true;
 trash.querySelector('.arcade-trash-title').hidden=true;trash.querySelector('.arcade-trash-actions').hidden=true;
};
window.arcadeUnobserveMedalSocial=card=>{arcadeMedalSocialObserver?.unobserve(card);};
window.arcadeAttachLegacyScoreActions=(card,scoreId,player,game)=>{
 const id=Number(scoreId);if(!Number.isSafeInteger(id)||id<=0)return;
 const award={id,player:player||'Arcade player',game:game||'Arcade score'};
 const row=document.createElement('div');row.className='mom-thread-actions';
 const props=document.createElement('button');props.type='button';props.className='mom-props';props.textContent='❤️ GIVE PROPS';props.addEventListener('click',()=>arcadeOpenSocial(id,award,props,false));
 const say=document.createElement('button');say.type='button';say.className='mom-say';say.textContent='💬 SAY SOMETHING';say.addEventListener('click',()=>arcadeOpenTrash(id,award,say,null));
 row.append(props,say);card.append(row);
};
/* Arcade-wide Trash Talk: independent of medal-score conversations. */
(()=>{
 const base='https://jrqzwlowxofnyqpmjgkg.supabase.co/functions/v1';
 const feed=document.getElementById('arcade-community-feed');if(!feed)return;
 const status=document.getElementById('arcade-community-status');
 const ownedKey='arcade-community-owned-v1',deviceKey='arcade-social-device-token';
 // Reuse the exact existing device-token helper, preserving per-device deletion ownership.
 const token=()=>arcadeDeviceToken();
 const owned=()=>{try{return JSON.parse(localStorage.getItem(ownedKey)||'[]')}catch{return []}};
 const saveOwned=ids=>{try{localStorage.setItem(ownedKey,JSON.stringify([...new Set(ids)].slice(-200)))}catch{}};
 let dialog=null,widget=null,captcha='',selectedDelete=null;
 async function load(){status.textContent='';try{const r=await fetch(base+'/social-arcade-community',{cache:'no-store',headers:{apikey:ARCADE_SOCIAL.anon,Authorization:'Bearer '+ARCADE_SOCIAL.anon}});const data=await r.json();if(!r.ok)throw Error(data.error||'Community unavailable');feed.replaceChildren();const comments=Array.isArray(data.comments)?data.comments:[];if(!comments.length){feed.textContent='NO TRASH TALK YET. START THE CONVERSATION!';return;}const mine=new Set(owned());for(const c of comments){const row=document.createElement('div');row.className='arcade-community-entry';const name=document.createElement('strong');name.textContent=c.player_initials||'???';const time=document.createElement('time');time.textContent=c.created_at?new Date(c.created_at).toLocaleString():'';const msg=document.createElement('div');msg.className='arcade-community-message';msg.textContent=c.message||'';row.append(name,time,msg);if(mine.has(c.id)){const del=document.createElement('button');del.textContent='DELETE MY MESSAGE';del.addEventListener('click',()=>open(c.id));row.append(del)}window.arcadeAttachPublicThread?.(row,'community:'+String(c.id),'Trash Talk All');feed.append(row)}}catch(e){feed.textContent='TRASH TALK TEMPORARILY UNAVAILABLE';status.textContent='Could not reach the community service. On localhost, browser or service restrictions may apply. Try the live site. '+(e?.message||'')}}
 function close(){if(widget!==null&&window.turnstile?.remove)try{window.turnstile.remove(widget)}catch{}widget=null;captcha='';dialog?.remove();dialog=null;document.body.classList.remove('arcade-social-open')}
 function open(id=null){close();selectedDelete=id;dialog=document.createElement('div');dialog.className='arcade-community-dialog';dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');const box=document.createElement('div');box.className='arcade-community-modal';const heading=document.createElement('h3');heading.textContent=id?'DELETE YOUR MESSAGE':'👾 TRASH TALK ALL';box.append(heading);let initials,message;if(!id){const label=document.createElement('label');label.textContent='YOUR INITIALS (1–3)';initials=document.createElement('input');initials.maxLength=3;initials.value=localStorage.getItem('arcade-trash-initials')||'';initials.addEventListener('input',()=>initials.value=initials.value.toUpperCase().replace(/[^A-Z0-9 ]/g,'').slice(0,3));const ml=document.createElement('label');ml.textContent='MESSAGE (160 CHARACTERS MAX)';message=document.createElement('textarea');message.maxLength=160;box.append(label,initials,ml,message)}else{const p=document.createElement('p');p.textContent='Delete the message posted from this device?';box.append(p)}const challenge=document.createElement('div');challenge.style.minHeight='65px';box.append(challenge);const result=document.createElement('p');result.setAttribute('role','status');result.textContent='Complete Cloudflare verification.';const submit=document.createElement('button');submit.textContent=id?'DELETE':'POST MESSAGE';const cancel=document.createElement('button');cancel.textContent='CANCEL';cancel.addEventListener('click',close);submit.addEventListener('click',async()=>{if(!captcha){result.textContent='Complete verification first.';return}const payload={action:id?'delete':'post',device_token:token(),turnstile_token:captcha};if(id)payload.comment_id=id;else{payload.player_initials=initials.value.trim();payload.message=message.value.trim();if(!/^[A-Z0-9 ]{1,3}$/.test(payload.player_initials)||!payload.player_initials||!payload.message||payload.message.length>160){result.textContent='Enter valid initials and a message (1–160 characters).';return}}submit.disabled=true;result.textContent='Saving…';try{const r=await fetch(base+'/social-arcade-community-write',{method:'POST',headers:{'Content-Type':'application/json',apikey:ARCADE_SOCIAL.anon,Authorization:'Bearer '+ARCADE_SOCIAL.anon},body:JSON.stringify(payload)});const d=await r.json();if(!r.ok||!d.success)throw Error(d.error||'Unable to save');if(id)saveOwned(owned().filter(x=>x!==id));else{saveOwned([...owned(),d.comment_id]);localStorage.setItem('arcade-trash-initials',payload.player_initials)}close();window.dispatchEvent(new Event('arcade-hub-social-changed'));await load()}catch(e){result.textContent=e.message;submit.disabled=false;if(widget!==null&&window.turnstile?.reset)window.turnstile.reset(widget);captcha=''}});box.append(result,submit,cancel);dialog.append(box);document.body.append(dialog);document.body.classList.add('arcade-social-open');dialog.addEventListener('click',e=>{if(e.target===dialog)close()});const start=Date.now();const init=()=>{if(!dialog)return;if(window.turnstile?.render){try{widget=window.turnstile.render(challenge,{sitekey:ARCADE_SOCIAL.siteKey,callback:t=>{captcha=t;result.textContent='Ready to submit.'},'expired-callback':()=>{captcha='';result.textContent='Verification expired.'}})}catch{result.textContent='Verification unavailable.'}}else if(Date.now()-start<12000)setTimeout(init,250);else result.textContent='Verification did not load.'};init();cancel.focus()}
 window.addEventListener('arcade-threads-ready',load);document.getElementById('arcade-community-refresh')?.addEventListener('click',load);document.getElementById('arcade-community-compose')?.addEventListener('click',()=>open());load();
})();


/* Trophy Hunters: read-only leaderboard backed ONLY by permanent verified awards. */
(function initTrophyHunters(){
  const section=document.querySelector('#trophy-hunters-section');
  const podium=document.querySelector('#trophy-hunters-podium');
  const all=document.querySelector('#trophy-hunters-all');
  const dialog=document.querySelector('#trophy-hunters-dialog');
  const openButton=document.querySelector('#trophy-hunters-open');
  const closeButton=document.querySelector('#trophy-hunters-close');
  if(!section||!podium||!all||!dialog||!openButton||!closeButton)return;
  let rankings={},histories={},previousFocus=null,selectedMode='competitive',seasonYear=window.arcadeTrophyPoints.seasonYear(),snapshotReady=false,archive=null,snapshotDay=null;
  const modes=window.arcadeTrophyPoints,modeButtons=[...dialog.querySelectorAll('[data-trophy-ranking]')];
  const intro=document.querySelector('#trophy-hunters-mode-description'),archiveBox=document.querySelector('#trophy-season-archive'),archiveList=document.querySelector('#trophy-season-archive-list');
  const files={competitive:'trophy-hunter-competitive-rank-history.json',legacy:'trophy-hunter-point-rank-history.json',classic:'trophy-hunter-classic-rank-history.json',season:'trophy-hunter-season-rank-history.json'};
  const descriptions={competitive:'OFFICIAL RANKING • LIFETIME POINTS WITHOUT ARCADE OLYMPICS',legacy:'LIFETIME POINTS • ALL TROPHIES INCLUDING ARCADE OLYMPICS',classic:'LIFETIME TROPHY COUNT • ALL VERIFIED TROPHIES',season:'CALENDAR-YEAR POINTS • INCLUDES THIS YEAR’S ARCADE OLYMPICS'};
  const trendNote=document.querySelector('#trophy-hunters-trend-note');
  const pointLegend=document.querySelector('#trophy-point-legend');
  if(pointLegend&&window.arcadeTrophyPoints){
    for(const key of ['common','uncommon','rare','epic','legendary','divine','legacy','divine_platinum']){
      const item=document.createElement('span'),label=key==='divine_platinum'?'Divine Platinum':key[0].toUpperCase()+key.slice(1);
      const value=key==='divine_platinum'?window.arcadeTrophyPoints.PLATINUM:window.arcadeTrophyPoints.VALUES[key];
      item.textContent=label+' '+value+' PTS';pointLegend.append(item);
    }
  }
  const comparison=window.arcadeTrophyHunterCompare?.mount({
    button:document.querySelector('#trophy-compare-toggle'),rankView:document.querySelector('#trophy-hunters-rank-view'),
    panel:document.querySelector('#trophy-hunters-compare'),dialog,
    readRoster:async()=>{const r=await window.arcadeReadFeed('legends.json');if(!r.ok)throw Error('Roster unavailable');const data=await r.json();return Array.isArray(data.standings)?data.standings.map(x=>x.player):[];}
  });

  // Competition ranks: 1, 1, 3, not dense ranks 1, 1, 2.
  // Read-only projection of the already-computed official Season ranking. No refresh or mode changes.
  window.arcadeReadAttractSeason=()=>{
    const year=modes.seasonYear();
    if(Number(modes.easternDay().slice(0,4))<modes.FIRST_SEASON)return {year,state:'upcoming',rows:[]};
    if(!snapshotReady||year!==seasonYear)return null;
    return {year,state:'active',asOf:snapshotDay,rows:(rankings.season||[]).map(({rank,player,points,count})=>({rank,player,points,count}))};
  };
  function rankPlayers(awards,mode='legacy',year=window.arcadeTrophyPoints.seasonYear()){
    return window.arcadeTrophyPoints.rankPlayers(awards,window.arcadePublicAchievementCatalog,window.arcadeCountableAwards,mode,year);
  }
  function playerButton(hunter,small=false,mode=selectedMode){
    const rankHistory=histories[mode],metric=modes.metricFor(mode,seasonYear);
    const button=document.createElement('button');
    button.type='button';
    button.className=small?'trophy-hunters-podium-card':'trophy-hunters-row';
    const rank=document.createElement('span');
    rank.className='trophy-hunters-rank';
    rank.textContent=hunter.rank===1?'🥇 #1':hunter.rank===2?'🥈 #2':hunter.rank===3?'🥉 #3':'#'+hunter.rank;
    const name=document.createElement('strong');
    name.textContent=hunter.player;
    const count=document.createElement('span');
    count.className='trophy-hunters-count';
    const score=document.createElement('span');score.className='trophy-hunters-points';score.textContent=hunter.points.toLocaleString('en-US')+(mode==='classic'?' TROPHIES':' PTS');
    const awarded=document.createElement('span');awarded.className='trophy-hunters-earned-count';awarded.textContent=hunter.count+' VERIFIED '+(hunter.count===1?'TROPHY':'TROPHIES');
    count.append(score);if(mode!=='classic')count.append(awarded);
    const rankWrap=document.createElement('div');rankWrap.className='trophy-hunters-rank-stack';rankWrap.append(rank);
    const trends=window.arcadeTrophyHunterTrends;
    if(trends){
      const movement=trends.movement(rankHistory,hunter.player,hunter.rank,new Date(),metric);
      const delta=document.createElement('span');delta.className='trophy-rank-movement trophy-rank-'+movement.kind;
      delta.textContent=movement.text;delta.title=movement.label;delta.setAttribute('aria-label',movement.label);
      rankWrap.append(delta);
    }
    if(small){button.append(rankWrap,name,count);}
    else{
      const nameWrap=document.createElement('div');nameWrap.className='trophy-hunters-name-stack';nameWrap.append(name);
      const best=trends?.bestFor(rankHistory,hunter.player,metric);
      if(best){
        const detail=document.createElement('span');detail.className='trophy-rank-best';
        const date=new Date(best.date+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',year:'numeric'});
        detail.textContent='BEST #'+best.rank+' · '+date;nameWrap.append(detail);
      }
      button.append(rankWrap,nameWrap,count);
    }
    button.addEventListener('click',()=>{
      if(!dialog.hidden)dismiss();
      window.arcadeOpenPlayer?.(hunter.player);
    });
    return button;
  }
  function renderArchive(){
    if(!archiveBox||!archiveList)return;
    archiveBox.hidden=selectedMode!=='season';
    if(archiveBox.hidden)return;
    archiveList.replaceChildren();
    const records=archive?.schema_version===1&&archive.first_season===modes.FIRST_SEASON?Object.values(archive.seasons||{}).sort((a,b)=>b.year-a.year):[];
    if(!records.length){
      const note=document.createElement('p');note.textContent=archive?'No seasons have been finalized yet.':'Season archive temporarily unavailable.';archiveList.append(note);
    }
    for(const record of records){
      if(!Number.isInteger(record.year)||record.year<modes.FIRST_SEASON||!Array.isArray(record.champions)||!Array.isArray(record.standings))continue;
      const block=document.createElement('details'),summary=document.createElement('summary');
      summary.textContent=record.year+' • '+(record.champions.length?'🏆 '+record.champions.join(' & '):'No eligible trophies');block.append(summary);
      for(const r of record.standings){
        const row=document.createElement('div');row.className='trophy-season-archive-row';row.textContent='#'+r.rank+' '+r.player+' — '+r.points.toLocaleString('en-US')+' PTS ('+r.count+' trophies)';block.append(row);
      }
      archiveList.append(block);
    }
  }
  function renderRankView(){
    all.replaceChildren();
    for(const control of modeButtons){
      const active=control.dataset.trophyRanking===selectedMode;
      control.setAttribute('aria-pressed',String(active));control.classList.toggle('is-active',active);
      if(control.dataset.trophyRanking==='season')control.textContent='🔥 '+seasonYear+' SEASON';
    }
    if(intro)intro.textContent=descriptions[selectedMode];
    const rules=dialog.querySelector('.trophy-point-rules');if(rules)rules.hidden=selectedMode==='classic';
    const rankHistory=histories[selectedMode],hunters=rankings[selectedMode]||[],trends=window.arcadeTrophyHunterTrends;
    const unit=selectedMode==='classic'?'COUNT':'POINT';
    const beforeSeason=selectedMode==='season'&&Number(modes.easternDay().slice(0,4))<modes.FIRST_SEASON;
    if(trendNote){
      const ready=trends&&rankHistory?.snapshots?.[trends.shift(trends.day(),-7)];
      trendNote.textContent=beforeSeason?'INAUGURAL SEASON OPENS JANUARY 1, 2027 • MIDNIGHT EASTERN':
        ready?'7-DAY '+unit+' RANK MOVEMENT • BEST RANK SINCE '+rankHistory.started_on:
        rankHistory?.started_on?unit+' RANK TRACKING SINCE '+rankHistory.started_on+' • WEEKLY MOVEMENT REQUIRES A SNAPSHOT FROM 7 DAYS AGO':
        'RANK TRACKING BEGINS WITH THE NEXT COMPLETE OBSERVATION.';
    }
    if(!hunters.length){
      const empty=document.createElement('p');empty.className='trophy-hunters-empty';
      empty.textContent=beforeSeason?'EVERYONE STARTS AT ZERO. THE HUNT BEGINS JANUARY 1!':'NO ELIGIBLE TROPHIES YET. THE HUNT IS ON!';
      all.append(empty);
    }else hunters.forEach(h=>all.append(playerButton(h,false,selectedMode)));
    renderArchive();
  }
  function render(){
    podium.replaceChildren();
    const official=rankings.competitive||[];
    if(!official.length){const empty=document.createElement('p');empty.className='trophy-hunters-empty';empty.textContent='THE HUNT IS ON! FIRST VERIFIED TROPHY TAKES THE LEAD.';podium.append(empty);}
    else official.filter(h=>h.rank<=3).forEach(h=>podium.append(playerButton(h,true,'competitive')));
    openButton.disabled=!snapshotReady;
    renderRankView();
  }
  function chooseMode(mode){
    if(!Object.hasOwn(modes.MODES,mode))return;
    selectedMode=mode;renderRankView();comparison?.setRankingMode(mode,seasonYear);
  }
  for(const control of modeButtons)control.addEventListener('click',()=>chooseMode(control.dataset.trophyRanking));
  async function refresh(){
    if(!window.arcadePublicAchievementCatalog||!window.arcadeTrophyPoints){
      if(!snapshotReady){podium.textContent='LOADING VERIFIED TROPHY VALUES…';openButton.disabled=true;}return;
    }
    try{
      const response=await window.arcadeReadFeed('verified-challenge-awards.json');
      if(!response.ok)throw Error('Trophy ledger unavailable');
      const data=await response.json();
      if(data.schema_version!==1||!Array.isArray(data.awards))throw Error('Invalid verified trophy ledger');
      const trends=window.arcadeTrophyHunterTrends;
      if(!trends)throw Error('Trophy rank tracking unavailable');
      const readJSON=file=>fetch('./'+file+'?refresh='+Date.now(),{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null);
      const [dynamic,rawArchive,...rawHistories]=await Promise.all([trends.fetchDynamic(window),readJSON('trophy-hunter-seasons.json'),...Object.values(files).map(readJSON)]);
      const verified=[...data.awards,...dynamic],year=modes.seasonYear(),next={},nextHistories={};
      for(const [i,mode] of Object.keys(files).entries()){
        next[mode]=rankPlayers(verified,mode,year);
        const h=rawHistories[i],metric=modes.metricFor(mode,year);
        // Never mistake legacy or previous-year observations for this mode's history.
        nextHistories[mode]=h?.schema_version===1&&h.metric===metric?h:null;
      }
      rankings=next;histories=nextHistories;seasonYear=year;archive=rawArchive;snapshotReady=true;snapshotDay=modes.easternDay();
      render();comparison?.setSnapshot(verified,rankings.legacy);comparison?.setRankingMode(selectedMode,seasonYear);
    }catch(_){
      comparison?.markStale();
      if(!snapshotReady){podium.textContent='VERIFIED TROPHY STANDINGS TEMPORARILY UNAVAILABLE';openButton.disabled=true;}
    }
  }
  function open(){
    if(!snapshotReady)return;
    previousFocus=document.activeElement;chooseMode('competitive');
    dialog.hidden=false;
    document.body.classList.add('trophy-hunters-dialog-open');
    closeButton.focus();
  }
  function dismiss(){
    comparison?.close(false);
    dialog.hidden=true;
    document.body.classList.remove('trophy-hunters-dialog-open');
    previousFocus?.focus?.();
  }
  openButton.addEventListener('click',open);
  closeButton.addEventListener('click',dismiss);
  dialog.addEventListener('click',e=>{if(e.target===dialog)dismiss();});
  document.addEventListener('keydown',e=>{
    if(dialog.hidden)return;
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();dismiss();}
    else if(e.key==='Tab'){
      const controls=[...dialog.querySelectorAll('button:not([disabled]),select:not([disabled]),summary')].filter(el=>!el.closest('[hidden]'));
      if(!controls.length)return;
      if(e.shiftKey&&document.activeElement===controls[0]){
        e.preventDefault();controls[controls.length-1].focus();
      }else if(!e.shiftKey&&document.activeElement===controls[controls.length-1]){
        e.preventDefault();controls[0].focus();
      }
    }
  });
  const huntersPoll=window.arcadeVisiblePoll(refresh,10*60*1000);
  window.addEventListener('arcade-trophy-catalog-ready',huntersPoll.refresh);
  window.addEventListener('arcade-trivia-awards-changed',huntersPoll.refresh);
  window.addEventListener('arcade-guy-night-badges-changed',huntersPoll.refresh);
})();
