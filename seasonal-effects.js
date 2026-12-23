/* Decorative only. No score, award, identity, notification, or network access. */
(function(root){
'use strict';
const labels={christmas:'Christmas',new_year:"New Year's",valentines:"Valentine's Day",mar10:'MAR10 Day',st_patricks:"St. Patrick's Day",easter:'Easter',may_fourth:'May the Fourth',independence:'Fourth of July',fathers:"Father's Day",star_trek:'Star Trek Day',video_games:'Video Games Day',columbus:'Columbus Day',halloween:'Halloween',thanksgiving:'Thanksgiving',friday_13:'Friday the 13th',olympics:'Arcade Olympics'};
const utc=(y,m,d)=>new Date(Date.UTC(y,m-1,d));
const nth=(y,m,w,n)=>1+(w-utc(y,m,1).getUTCDay()+7)%7+(n-1)*7;
function easter(y){const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),n=h+l-7*m+114;return utc(y,Math.floor(n/31),n%31+1);}
const eastern=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'numeric',day:'numeric'});
function dateParts(now){const p=Object.fromEntries(eastern.formatToParts(now).map(x=>[x.type,x.value]));return {y:+p.year,m:+p.month,d:+p.day};}
function themeFor(now=new Date()){
 const {y,m,d}=dateParts(now), day=utc(y,m,d), e=easter(y);
 if(m===12&&d>=18&&d<=25)return 'christmas';
 if((m===12&&d===31)||(m===1&&d===1))return 'new_year';
 if(+day===+e)return 'easter';
 if(+day===+e-3*86400000)return 'olympics';
 const fixed={'2-14':'valentines','3-10':'mar10','3-17':'st_patricks','5-4':'may_fourth','7-4':'independence','9-8':'star_trek','9-12':'video_games','10-31':'halloween'};
 if(fixed[m+'-'+d])return fixed[m+'-'+d];
 if(m===6&&d===nth(y,m,0,3))return 'fathers';
 if(m===10&&d===nth(y,m,1,2))return 'columbus';
 if(m===11&&d===nth(y,m,4,4))return 'thanksgiving';
 if(d===13&&day.getUTCDay()===5)return 'friday_13';
 return null;
}
const sprites={
 tree:['....Y....','...YGY...','....G....','...GGG...','..GYGRG..','...GGG...','..GGYGG..','.GGRGGYG.','..GGGGG..','.GYGGGRG.','GGGGGGGGG','...BBB...','...BBB...'],
 bow:['RR...RR','RRR.RRR','RRRRRRR','.RRRRR.','...R...','..R.R..','.R...R.'],
 heart:['.RR.RR.','RRRRRRR','RRRRRRR','.RRRRR.','..RRR..','...R...'],
 star:['...Y...','...Y...','YYYYYYY','.YYYYY.','..YYY..','.YY.YY.','.Y...Y.'],
 shamrock:['.GG.GG.','GGGGGGG','.GGGGG.','..GGG..','.GG.GG.','GGG.GGG','.GG...G','...G...'],
 egg:['..YYY..','.YYYYY.','.YPYPY.','YYYYYYY','PPPPPPP','YYYYYYY','.YWWWY.','..YYY..'],
 rabbit:['.W...W.','.WP.PW.','.W...W.','..WWW..','.WWWWW.','.WK.WK.','.WWPWW.','..WWW..'],
 bat:['K.....K','KK...KK','KKK.KKK','KKKKKKK','.KKRKK.','..KKK..','...K...'],
 cat:['K...K','KK.KK','KKKKK','KYKYK','KKKKK','.KKK.','..KKKK','..KK.K','..KKKK'],
 pumpkin:['...G...','..GGG..','.OOOOO.','OOKOKOO','OOOOOOO','OOKKKOO','.OOOOO.'],
 leaf:['....O..','...OOO.','.OOOOOO','OOOOOO.','.OOO..O','..O..O.','....O..'],
 turkey:['.ORORO.','ORORORO','ORBRBRO','.BBBBB.','..BYB..','..BB...','..O.O..'],
 coin:['.YYY.','YOOOY','YOYOY','YOYOY','YOOOY','.YYY.'],
 mushroom:['..RRR..','.RRWRR.','RRWWWRR','RRRRRRR','..WWW..','..WKW..','..WWW..'],
 torch:['...Y...','..OYO..','.OOYOO.','..OOO..','..YYY..','...Y...','...Y...','...Y...'],
 pad:['.......','.PPPPP.','PPWPPYP','PWWWYPP','PPWPPPP','PP...PP'],
 comet:['W......','.W.....','..W....','...C...','....CC.','....CCC','.....CC'],
 father:['..HHHHHHH..','.HHHHHHHHH.','.HHSSSSSHH.','..SSSSSSS..','.SSKSSSKSS.','.SSSSSSSSS.','..SKKKKKS..','..KKSSSKK..','...SSSSS...','....SSS....','..CCCCCCC..','.CCCCCCCCC.','CCCCCCCCCCC'],
 galleon:['......Y......','.....RYR.....','......B......','...W..B.W....','..WWW.B.WW...','.WWWW.B.WWW..','.WWWWWB.WWWW.','......B......','BBYBBBYBBBYBB','.BBBBBBBBBBB.','..OOOOOOOOO..','...BBBBBBB...','..CC..CCC..CC'],
 italian_flag:['GGGGWWWWRRRR','GGGGWWWWRRRR','GGGGWWWWRRRR','GGGGWWWWRRRR','GGGGWWWWRRRR','GGGGWWWWRRRR','GGGGWWWWRRRR','GGGGWWWWRRRR'],
 compass:['..YYY..','.YWWCY.','YWRCWWY','YWCRWWY','YWWCWWY','.YWWWY.','..YYY..'],
 gift:['.R...R.','..R.R..','YYYYYYY','GGGRGGG','GGGRGGG','GGGRGGG','GGGRGGG'],
 ghost:['..WWW..','.WWWWW.','WWKWWKW','WWWWWWW','WWWWWWW','WW.W.WW'],
 burst:['Y..Y..Y','.Y.Y.Y.','..YYY..','YYYYYYY','..YYY..','.Y.Y.Y.','Y..Y..Y']
};
const colors={W:'#fff5e9',Y:'#ffdb68',G:'#45d87e',R:'#ff4d71',O:'#ff963d',B:'#9e6440',P:'#ff8fdf',C:'#78efff',K:'#2b183b',S:'#ffc499',H:'#5c352b'};
const config={
 christmas:{items:['tree','bow','gift'],palette:['#fff','#d8f7ff','#b5d7ff'],kind:'snow',accent:'#49df85'},
 new_year:{items:['burst','star'],palette:['#ffe16d','#ff88d1','#7efaff','#b2f77b'],kind:'confetti',accent:'#ffe16d'},
 valentines:{items:['heart'],palette:['#ff7cae','#f9a0d9','#ff446d'],kind:'float',accent:'#ff7cae'},
 mar10:{items:['coin','mushroom','star'],palette:['#ffcf4d','#ff5353','#fff'],kind:'float',accent:'#ffd55d'},
 st_patricks:{items:['shamrock','coin'],palette:['#71ff95','#63cf58','#ffdc6b'],kind:'float',accent:'#73ed91'},
 easter:{items:['egg','rabbit'],palette:['#f5c0f7','#a5f8d0','#fff5aa','#b5d8ff'],kind:'float',accent:'#f5c0f7'},
 may_fourth:{items:['comet','star'],palette:['#fff','#b2e5ff','#a0aaff'],kind:'stars',accent:'#a3caff'},
 independence:{items:['burst','star'],palette:['#fa5266','#fff','#6ba9ff'],kind:'fireworks',accent:'#91baff'},
 fathers:{items:['pad','father'],palette:['#ffdf75','#75daf9','#80eab0'],kind:'float',accent:'#75daf9'},
 star_trek:{items:['comet','star'],palette:['#8feaff','#e6fbff','#ffd46e'],kind:'stars',accent:'#8feaff'},
 video_games:{items:['pad','coin','star'],palette:['#9cfa77','#ff65cb','#80edff','#ffd75c'],kind:'float',accent:'#ff65cb'},
 columbus:{items:['galleon','italian_flag'],palette:['#69e29a','#fff5e9','#ff4d71','#ffbf72'],kind:'float',accent:'#ffbf72'},
 halloween:{items:['bat','cat','pumpkin'],palette:['#ff9b43','#9b6ed7','#683dac'],kind:'bats',accent:'#ffa45a'},
 thanksgiving:{items:['leaf','turkey','pumpkin'],palette:['#ed8c3d','#f7bf65','#b97548'],kind:'leaf',accent:'#f7bf65'},
 friday_13:{items:['ghost','bat'],palette:['#ab88d7','#8a7a9d','#6d597d'],kind:'bats',accent:'#ab88d7'},
 olympics:{items:['torch','star','coin'],palette:['#ffcf57','#fff2ab','#fa9a52'],kind:'float',accent:'#ffcf57'}
};
if(typeof module!=='undefined'&&module.exports){module.exports={themeFor,dateParts,easter,nth,labels,config,sprites};}
if(!root.document)return;
const doc=root.document;
function start(){
 const hero=doc.querySelector('.hero .neon-frame'),attract=doc.getElementById('arcade-attract');
 if(!hero)return;
 const canvas=doc.createElement('canvas');canvas.className='seasonal-particles';canvas.setAttribute('aria-hidden','true');canvas.hidden=true;
 doc.body.append(canvas);
 const ctx=canvas.getContext('2d');if(!ctx)return;
 const decor=doc.createElement('div');decor.className='seasonal-logo-decor';decor.setAttribute('aria-hidden','true');decor.hidden=true;
 const ornaments=[0,1].map(n=>{const c=doc.createElement('canvas');c.width=48;c.height=48;c.className='seasonal-ornament seasonal-ornament-'+n;decor.append(c);return c;});
 hero.append(decor);
 const attractDecor=attract?doc.createElement('div'):null;
 const attractOrnaments=attractDecor?[0,1].map(n=>{const c=doc.createElement('canvas');c.width=64;c.height=64;c.className='seasonal-ornament seasonal-ornament-'+n;attractDecor.append(c);return c;}):[];
 if(attractDecor){attractDecor.className='seasonal-attract-decor';attractDecor.setAttribute('aria-hidden','true');attractDecor.hidden=true;attract.append(attractDecor);}
 const motion=root.matchMedia('(prefers-reduced-motion: reduce)');
 let key=null,preview=null,previewUntil=0,raf=0,last=0,w=0,h=0,particles=[],mode=false,ratio=1;
 const pick=a=>a[Math.floor(Math.random()*a.length)];
 function sprite(c,name,x,y,scale){const rows=sprites[name];if(!rows)return;
  rows.forEach((row,j)=>[...row].forEach((v,i)=>{if(colors[v]){c.fillStyle=colors[v];c.fillRect(Math.round(x+i*scale),Math.round(y+j*scale),scale,scale);}}));}
 function drawOrnaments(){
  const t=config[key];decor.hidden=!t;if(attractDecor)attractDecor.hidden=!t;
  if(!t)return;
  [ornaments,attractOrnaments].forEach(group=>group.forEach((c,i)=>{const x=c.getContext('2d'),name=t.items[i%t.items.length],s=sprites[name],size=c.width,scale=Math.max(2,Math.floor((size-8)/Math.max(s.length,s[0].length)));if(!x)return;x.clearRect(0,0,size,size);sprite(x,name,Math.floor((size-s[0].length*scale)/2),Math.floor((size-s.length*scale)/2),scale);}));
 }
 function fit(){
  const nextW=root.innerWidth,nextH=root.innerHeight,nextRatio=Math.min(root.devicePixelRatio||1,1.5);
  if(w===nextW&&h===nextH&&ratio===nextRatio)return false;
  w=nextW;h=nextH;ratio=nextRatio;
  canvas.width=Math.max(1,Math.floor(w*ratio));canvas.height=Math.max(1,Math.floor(h*ratio));ctx.setTransform(ratio,0,0,ratio,0,0);ctx.imageSmoothingEnabled=false;
  return true;
 }
 function make(t,initial){
  const edge=Math.random()<.5,frac=(mode||t.kind==='snow')?Math.random():edge?Math.random()*.19:.81+Math.random()*.19;
  const up=t.kind==='float'||t.kind==='stars';
  return {x:frac*w,y:initial?Math.random()*h:up?h+24:-24,v:12+Math.random()*(mode?47:23),phase:Math.random()*Math.PI*2,size:t.kind==='snow'?1+Math.floor(Math.random()*4):2+Math.floor(Math.random()*3),color:pick(t.palette),item:Math.random()<.24?pick(t.items):null,direction:edge?-1:1};
 }
 function reset(){
  const t=config[key],snow=t?.kind==='snow';
  const count=snow?(mode?(w<600?84:128):(w<600?48:76)):(mode?(w<600?34:64):(w<600?16:28));
  particles=t?Array.from({length:count},()=>make(t,true)):[];last=0;
 }
 function stop(){if(raf)root.cancelAnimationFrame(raf);raf=0;last=0;ctx.clearRect(0,0,w,h);}
 function frame(ts){
  raf=0;
  if(!key||doc.hidden||motion.matches)return;
  if(last&&ts-last<32){raf=root.requestAnimationFrame(frame);return;}
  const dt=last?Math.min((ts-last)/1000,.09):.033;last=ts;ctx.clearRect(0,0,w,h);
  const t=config[key];
  particles.forEach((p,i)=>{
   const up=t.kind==='float'||t.kind==='stars';
   p.y+=(up?-1:1)*p.v*dt;p.phase+=dt*(t.kind==='bats'?3:1.2);p.x+=Math.sin(p.phase)*dt*(t.kind==='snow'?13:t.kind==='bats'?24:7);
   if(p.y>h+35||p.y<-35){particles[i]=make(t,false);return;}
   ctx.globalAlpha=t.kind==='snow'?(mode?.80:(p.x>w*.19&&p.x<w*.81?.36:.67)):(mode?.72:.54);
   if(t.kind==='fireworks'||(key==='new_year'&&p.item)){
    // Slow expanding, non-flashing pixel bursts.
    const r=5+(1+Math.sin(p.phase))*10;ctx.fillStyle=p.color;
    for(let n=0;n<8;n++){const a=n*Math.PI/4;ctx.fillRect(Math.round(p.x+Math.cos(a)*r),Math.round(p.y+Math.sin(a)*r),2,2);}
   }else if(t.kind==='snow'&&p.size===4&&i%4===0){
    ctx.fillStyle=p.color;const x=Math.round(p.x),y=Math.round(p.y);ctx.fillRect(x-2,y,5,1);ctx.fillRect(x,y-2,1,5);ctx.fillRect(x-1,y-1,3,3);
   }else if(p.item&&t.kind!=='snow'&&t.kind!=='stars'&&i%3===0){sprite(ctx,p.item,p.x,p.y,mode?3:2);}
   else{ctx.fillStyle=p.color;const s=p.size;ctx.fillRect(Math.round(p.x),Math.round(p.y),t.kind==='stars'?s*2:s,t.kind==='confetti'?s*2:s);}
  });
  ctx.globalAlpha=1;raf=root.requestAnimationFrame(frame);
 }
 function sync(){
  if(preview&& (Date.now()>=previewUntil||!doc.getElementById('seasonal-preview-select'))){preview=null;previewUntil=0;}
  const next=preview==='off'?null:preview||themeFor(),activeAttract=Boolean(attract&&!attract.hidden);
  if(next!==key||activeAttract!==mode){
   stop();key=next;mode=activeAttract;
   if(mode)attract.append(canvas);else doc.body.append(canvas);
   canvas.classList.toggle('seasonal-attract-particles',mode);
   doc.documentElement.dataset.seasonalTheme=key||'';
   if(key)doc.documentElement.style.setProperty('--seasonal-accent',config[key].accent);else doc.documentElement.style.removeProperty('--seasonal-accent');
   drawOrnaments();fit();reset();
  }
  canvas.hidden=!key||motion.matches||doc.hidden;
  if(canvas.hidden){stop();}else if(!raf){raf=root.requestAnimationFrame(frame);}
  const select=doc.getElementById('seasonal-preview-select'),status=doc.getElementById('seasonal-preview-status');
  if(select&&select.value!==(preview||'auto'))select.value=preview||'auto';
  if(status){const message=preview?'Local preview only · expires after 5 minutes.':key?'Automatic · '+labels[key]:'Automatic · standard arcade appearance';if(status.textContent!==message)status.textContent=message;}
 }
 doc.addEventListener('change',event=>{
  const s=event.target;if(s.id!=='seasonal-preview-select'||!s.closest('#arcade-developer-control'))return;
  if(s.value!=='auto'&&s.value!=='off'&&!config[s.value])return;
  preview=s.value==='auto'?null:s.value;previewUntil=preview?Date.now()+300000:0;sync();
 });
 doc.addEventListener('visibilitychange',sync);root.addEventListener('pageshow',sync);
 let resizeTimer=0;
 root.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(key&&fit())reset();sync();},160);},{passive:true});
 motion.addEventListener?.('change',sync);
 if(attract)new MutationObserver(sync).observe(attract,{attributes:true,attributeFilter:['hidden']});
 const control=doc.getElementById('arcade-developer-control');if(control)new MutationObserver(sync).observe(control,{childList:true,attributes:true,attributeFilter:['hidden']});
 root.setInterval(sync,30000);sync();
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',start,{once:true});else start();
})(typeof window!=='undefined'?window:globalThis);
