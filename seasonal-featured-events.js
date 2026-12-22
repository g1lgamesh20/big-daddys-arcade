/* Independent seasonal events; no award rules or private trophy metadata. */
(() => {
  'use strict';
  const clownIds = new Set(['70346','51765','50230','50231','50232','114354','114356']);
  function eastern(now) {
    const parts = new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',hourCycle:'h23'}).formatToParts(now);
    return Object.fromEntries(parts.filter(p=>p.type!=='literal').map(p=>[p.type,Number(p.value)]));
  }
  function easter(year) {
    const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4,
      f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,
      i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451);
    return [Math.floor((h+l-7*m+114)/31),(h+l-7*m+114)%31+1];
  }
  function events(now) {
    const {year,month,day,hour}=eastern(now), result=[];
    if(year<2027 || hour<9)return result;
    if(month===4&&day===1)result.push('april-fools');
    if(month===4&&day===2)result.push('reveal');
    const [em,ed]=easter(year);
    if(month===em&&day===ed)result.push('easter');
    return result;
  }
  async function select(kind,year,catalog,pool,tags) {
    if(tags?.schema_version!==1||!tags.games||!Array.isArray(tags.active_ids)||tags.active_ids.length<300||!Array.isArray(tags.unavailable_tag_ids))throw Error('Tag inventory unavailable');
    const active=new Set(tags.active_ids), unavailable=new Set(tags.unavailable_tag_ids);
    const playable=id=>id!=='1'&&active.has(id)&&!unavailable.has(id)&&Array.isArray(tags.games[id]?.tags)&&tags.games[id].tags.every(t=>typeof t==='string'&&t.trim().toLowerCase()!=='unplayable');
    const excluded=new Set(pool.excluded_game_ids.map(String));
    const ids=(kind==='april-fools'?[...clownIds]:Object.keys(catalog.games).filter(id=>!excluded.has(id)&&!clownIds.has(id)&&playable(id))).sort();
    if(!ids.length)throw Error('No eligible featured game');
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('arcade-'+kind+':'+year));
    const idx=Number(new DataView(digest).getBigUint64(0)%BigInt(ids.length));
    if(excluded.has(ids[idx])||!catalog.games[ids[idx]]||!playable(ids[idx]))throw Error('Selected game unavailable');
    return [ids[idx],catalog.games[ids[idx]]];
  }
  async function render(now=new Date()) {
    const root=document.getElementById('seasonal-featured-events');
    if(!root)return;
    const kinds=events(now);root.replaceChildren();root.hidden=!kinds.length;
    if(!kinds.length)return;
    let data;
    if(kinds.some(k=>k!=='reveal')){
      try {data=await Promise.all(['monthly-game-catalog.json','monthly-game-pool.json','iscored-game-tags.json'].map(async path=>{const r=await fetch(path,{cache:'no-store'});if(!r.ok)throw Error(path);return r.json();}));}
      catch(error){console.warn('Seasonal game unavailable',error);}
    }
    if(events(new Date()).join()!==kinds.join())return;
    for(const kind of kinds){
      const card=document.createElement('article');card.className='seasonal-featured-card';
      const title=document.createElement('h2');title.textContent=kind==='easter'?'🐰 HAPPY EASTER!':kind==='reveal'?'🤡 APRIL FOOLS!':'🤡 APRIL FOOLS ARCADE CHALLENGE!';
      card.append(title);
      const body=document.createElement('p');
      if(kind==='reveal')body.textContent="You didn't really think we were giving out a trophy THAT easily, did you? Thanks for playing along!";
      else {
        const game=document.createElement('strong');game.className='seasonal-featured-game';
        try {if(!data)throw Error('Unavailable');const [,name]=await select(kind,eastern(now).year,...data);game.textContent=name;}
        catch(error){game.textContent='FEATURED GAME UNAVAILABLE';}
        card.append(game);
        body.textContent=kind==='easter'?'Submit an approved score today to chase EGG-STRA LIFE! Featured game optional. ONE CREDIT ONLY!':'Submit an approved score on this featured game today to chase the APRIL FOOLS achievement. ONE CREDIT ONLY!';
      }
      card.append(body);root.append(card);
    }
  }
  if(typeof module!=='undefined'&&module.exports){module.exports={eastern,easter,events,select};return;}
  let last='';
  function tick(){const key=events(new Date()).join();if(key!==last){last=key;render().catch(console.warn);}}
  tick();setInterval(tick,30000);document.addEventListener('visibilitychange',tick);
})();
