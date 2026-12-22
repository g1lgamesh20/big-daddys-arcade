/* Presentation only: use the existing birthday roster, no writes, awards or pushes. */
(() => {
  'use strict';
  const easternDay = now => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));
    return p.year+'-'+p.month+'-'+p.day;
  };
  function today(config, now=new Date()) {
    const day=easternDay(now);
    if(!config||typeof config.effective_from!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(config.effective_from)||day<config.effective_from||!config.birthdays||Array.isArray(config.birthdays)||typeof config.birthdays!=='object')return [];
    // Match the existing greeting and award evaluators: literal month/day.
    return Object.entries(config.birthdays).filter(([name,date])=>/^[A-Z0-9 ]{1,24}$/.test(name)&&name.trim()===name&&date===day.slice(5)).map(([name])=>name).sort();
  }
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
  function card(name,{attract=false,preview=false}={}) {
    const article=element('article','birthday-card'+(attract?' birthday-card-attract':''));
    article.append(confetti());
    const banner=element('div','birthday-banner');
    banner.append(element('p','birthday-kicker',preview?'OPERATOR PREVIEW — SAMPLE ONLY':'🎉 BIRTHDAY SPOTLIGHT 🎉'),cake());article.append(banner);
    const row=element('div','birthday-card-row'),message=element('div','birthday-message');
    message.append(element('h2','birthday-greeting','HAPPY BIRTHDAY, '+name+'!'),element('p','birthday-tagline','Another year, another level!'));
    row.append(portrait(name),message);article.append(row);
    article.append(element('p','birthday-bonus',name+', submit an approved arcade score today to pursue BIRTHDAY BONUS!'));
    if(preview)article.append(element('p','birthday-preview-note','Display preview only. No birthday, greeting, or trophy is recorded.'));
    return article;
  }
  if(typeof module!=='undefined'&&module.exports){module.exports={easternDay,today,card};return;}
  const home=document.getElementById('birthday-spotlight');
  if(!home)return;
  let config=null,request=null,loadedAt=0,homeKey='',previewDialog=null,admin=false;
  const refreshHome=(now=new Date())=>{
    const names=today(config,now),key=easternDay(now)+':'+names.join('|');
    if(key===homeKey)return;
    homeKey=key;home.replaceChildren(...names.map(name=>card(name)));home.hidden=!names.length;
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
    const names=today(config,now);
    // Don't start a celebration that would extend into the next Eastern day.
    if(!names.length||easternDay(now)!==easternDay(new Date(now.getTime()+dwell))){target.replaceChildren();return false;}
    target.replaceChildren(...names.map(name=>card(name,{attract:true})));return true;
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
  window.arcadeBirthdaySpotlight={renderAttract,mountPreview};
  function tick(){refreshHome();void load();}
  tick();setInterval(tick,30000);
  window.addEventListener('pageshow',tick);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick();});
})();
