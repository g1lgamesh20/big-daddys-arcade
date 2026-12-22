/* Presentation only: use the existing birthday roster, no writes, awards or pushes. */
(() => {
  'use strict';
  const easternDay = now => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));
    return p.year+'-'+p.month+'-'+p.day;
  };
  const DAY_MS=86400000;
  function dayIndex(iso){
    if(typeof iso!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(iso))return NaN;
    const ms=Date.parse(iso+'T00:00:00Z');
    return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===iso?ms/DAY_MS:NaN;
  }
  function birthdayWeek(config,now=new Date()){
    const day=easternDay(now),current=dayIndex(day),effective=dayIndex(config?.effective_from);
    if(!Number.isFinite(effective)||current<effective||!config.birthdays||Array.isArray(config.birthdays)||typeof config.birthdays!=='object')return [];
    const year=Number(day.slice(0,4)),matches=[];
    for(const [name,date] of Object.entries(config.birthdays)){
      if(!/^[A-Z0-9 ]{1,24}$/.test(name)||name.trim()!==name||typeof date!=='string'||!/^\d{2}-\d{2}$/.test(date))continue;
      // Calendar days, not elapsed 24-hour periods: handles DST and New Year.
      // A Feb 29 birthday still has no synthetic observance in non-leap years.
      for(const y of [year-1,year,year+1]){
        const birthday=dayIndex(y+'-'+date),offset=current-birthday;
        if(Number.isFinite(birthday)&&birthday>=effective&&Math.abs(offset)<=3){matches.push({name,offset});break;}
      }
    }
    return matches.sort((a,b)=>Math.abs(a.offset)-Math.abs(b.offset)||a.name.localeCompare(b.name));
  }
  function today(config,now=new Date()){return birthdayWeek(config,now).filter(x=>x.offset===0).map(x=>x.name);}
  function element(tag,cls,text){
    const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node;
  }
  function portrait(name) {
    const box=element('div','birthday-portrait');
    const fallback=element('span','birthday-portrait-fallback','🎂');
    fallback.setAttribute('aria-hidden','true');
    const image=element('img');
    image.alt='Arcade portrait of '+name;image.src='player-portraits/'+encodeURIComponent(name)+'.png';
    image.decoding='async';image.addEventListener('error',()=>{image.hidden=true;fallback.hidden=false;},{once:true});
    fallback.hidden=true;box.append(image,fallback);return box;
  }
  function confetti(){
    const layer=element('div','birthday-confetti');
    layer.setAttribute('aria-hidden','true');
    for(let i=0;i<24;i++)layer.append(element('i','birthday-confetti-piece birthday-confetti-'+i));
    return layer;
  }
  function cake(){
    const art=element('span','birthday-pixel-cake');
    art.setAttribute('aria-hidden','true');return art;
  }
  function card(name,{attract=false,preview=false,offset=0}={}) {
    const article=element('article','birthday-card'+(attract?' birthday-card-attract':''));
    article.append(confetti());
    const banner=element('div','birthday-banner');
    banner.append(element('p','birthday-kicker',preview?'OPERATOR PREVIEW — SAMPLE ONLY':offset===0?'🎉 BIRTHDAY SPOTLIGHT 🎉':'🎉 BIRTHDAY WEEK 🎉'),cake());article.append(banner);
    const row=element('div','birthday-card-row'),message=element('div','birthday-message');
    const greeting=offset<0?'HAPPY EARLY BIRTHDAY, ':offset>0?'HAPPY BELATED BIRTHDAY, ':'HAPPY BIRTHDAY, ';
    const n=Math.abs(offset),days=n===1?'DAY':'DAYS';
    const timing=offset<0?'BIRTHDAY IN '+n+' '+days:offset>0?'BIRTHDAY WAS '+n+' '+days+' AGO':'Another year, another level!';
    message.append(element('h2','birthday-greeting',greeting+name+'!'),element('p','birthday-tagline',timing));
    row.append(portrait(name),message);article.append(row);
    article.append(element('p','birthday-bonus',offset===0?name+', submit an approved arcade score today to pursue BIRTHDAY BONUS!':offset<0?'On your birthday, submit an approved arcade score to pursue BIRTHDAY BONUS!':'Birthday Bonus applies only to scores submitted on your actual birthday.'));
    if(preview)article.append(element('p','birthday-preview-note','Display preview only. No birthday, greeting, or trophy is recorded.'));
    return article;
  }
  if(typeof module!=='undefined'&&module.exports){module.exports={easternDay,today,birthdayWeek,card};return;}
  const home=document.getElementById('birthday-spotlight');
  if(!home)return;
  let config=null,request=null,loadedAt=0,homeKey='',previewDialog=null,admin=false,attractKey='',attractIndex=0;
  const refreshHome=(now=new Date())=>{
    const names=birthdayWeek(config,now),key=easternDay(now)+':'+JSON.stringify(names);
    if(key===homeKey)return;
    homeKey=key;home.replaceChildren(...names.map(({name,offset})=>card(name,{offset})));home.hidden=!names.length;
  };
  async function load(){
    if(request)return request;
    if(loadedAt&&Date.now()-loadedAt<300000)return;
    request=(async()=>{try{
      const r=await fetch('./player-birthdays.json',{cache:'no-store'});
      if(!r.ok)throw Error('Birthday roster unavailable');
      config=await r.json();loadedAt=Date.now();
    }catch{config=null;loadedAt=0;}finally{request=null;refreshHome();}})();
    return request;
  }
  function renderAttract(dwell=9500,now=new Date()){
    const target=document.getElementById('attract-birthday-cards');
    if(!target)return false;
    const names=birthdayWeek(config,now);
    // Don't start a celebration that would extend into the next Eastern day.
    if(!names.length||easternDay(now)!==easternDay(new Date(now.getTime()+dwell))){target.replaceChildren();return false;}
    // Rotate one celebrant per slide rather than clipping overlapping weeks.
    const key=easternDay(now)+':'+JSON.stringify(names);
    if(key!==attractKey){attractKey=key;attractIndex=0;}
    const {name,offset}=names[attractIndex++%names.length];
    target.replaceChildren(card(name,{attract:true,offset}));return true;
  }
  function mountPreview(host){
    if(!admin||!host)return;
    const section=element('section','trivia-operator');
    section.append(element('h3',null,'BIRTHDAY SPOTLIGHT'));
    const button=element('button','trivia-secondary','PREVIEW BIRTHDAY SPOTLIGHT');button.type='button';
    button.addEventListener('click',()=>{
      if(!admin)return;
      if(!previewDialog){
        previewDialog=element('dialog','birthday-preview-dialog');
        previewDialog.setAttribute('aria-label','Birthday Spotlight operator preview');
        const close=element('button','trivia-secondary','CLOSE PREVIEW');close.type='button';
        close.addEventListener('click',()=>previewDialog.close());
        previewDialog.append(card('DON',{preview:true}),close);document.body.append(previewDialog);
      }
      if(!previewDialog.open)previewDialog.showModal();
    });
    section.append(button);host.append(section);
  }
  window.addEventListener('arcade-verified-admin-changed',event=>{admin=event.detail?.verified===true;if(!admin&&previewDialog?.open)previewDialog.close();});
  window.arcadeBirthdaySpotlight={renderAttract,mountPreview,async badgePlayers(){await load();return birthdayWeek(config).map(x=>x.name);}};
  function tick(){refreshHome();void load();}
  tick();setInterval(tick,30000);
  window.addEventListener('pageshow',tick);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick();});
})();
