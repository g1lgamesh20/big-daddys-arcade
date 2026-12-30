/* Original passive 16-bit-inspired interludes. No game engine, score writes, network, or audio. */
(()=>{
 'use strict';
 const W=384,H=216,FPS=24;
 const overlay=document.getElementById('arcade-attract');
 if(!overlay)return;
 const modes=new Set(['neon-highway','cabinet-parade','pinball-frenzy']);
 const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
 const colors=['#62ffe0','#ff66cd','#ffcb68','#a98aff','#6faeff','#9bff70'];
 let active=null,frame=null,cabinetOffset=0;
 const mod=(n,m)=>((n%m)+m)%m;
 const rect=(c,x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));};
 const poly=(c,points,color)=>{
  c.fillStyle=color;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(Math.round(x),Math.round(y)):c.moveTo(Math.round(x),Math.round(y)));c.closePath();c.fill();
 };
 const line=(c,x1,y1,x2,y2,color,width=1)=>{
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(Math.round(x1),Math.round(y1));c.lineTo(Math.round(x2),Math.round(y2));c.stroke();
 };
 const disc=(c,x,y,r,color)=>{
  // Stepped raster circles instead of antialiased vector art.
  for(let j=-Math.floor(r);j<=r;j++){
   const dx=Math.floor(Math.sqrt(Math.max(0,r*r-j*j)));rect(c,x-dx,y+j,dx*2+1,1,color);
  }
 };
 function label(c,copy,x,y,size,color,maxWidth=undefined,align='center'){
  c.fillStyle=color;c.font='bold '+size+'px monospace';c.textAlign=align;c.textBaseline='middle';if(maxWidth===undefined)c.fillText(copy,Math.round(x),Math.round(y));else c.fillText(copy,Math.round(x),Math.round(y),maxWidth);
 }
 function stars(c,t,top=75){
  for(let i=0;i<40;i++){
   const x=mod(i*83+17-t*(1+i%3),W),y=mod(i*47+11,top);
   rect(c,x,y,i%8===0?2:1,1,i%5===0?'#ffe7bd':i%3===0?'#9bc4ff':'#6d6ca9');
  }
 }
 function skyline(c,t,y,amp,pitch,color,rate){
  const shift=mod(t*rate,pitch);
  const points=[[-pitch,H]];
  for(let i=-1;i<=Math.ceil(W/pitch)+1;i++){
   const x=i*pitch-shift;
   points.push([x,y-(amp*(.3+((i+22)*13%9)/14))],[x+pitch*.38,y-amp*(.4+((i+22)*7%11)/12)],[x+pitch*.76,y+amp*.14]);
  }
  points.push([W+pitch,H]);poly(c,points,color);
 }
 function car(c,x,y,t){
  c.save();c.translate(Math.round(x),Math.round(y));
  // Original wedge-shaped rear view: pixel-lit wheels, glass, body, lamps and bumper.
  poly(c,[[-68,29],[68,29],[78,37],[-78,37]],'#07060f');
  rect(c,-57,4,20,30,'#080912');rect(c,37,4,20,30,'#080912');
  rect(c,-54,26,14,5,'#28213d');rect(c,40,26,14,5,'#28213d');
  poly(c,[[-47,-18],[-31,-39],[30,-39],[48,-18],[61,-4],[62,17],[48,28],[-48,28],[-62,17],[-61,-4]],'#381558');
  poly(c,[[-47,-18],[-31,-38],[30,-38],[47,-18],[35,-12],[-35,-12]],'#f247a4');
  poly(c,[[-27,-34],[26,-34],[37,-19],[-37,-19]],'#111628');
  poly(c,[[-25,-32],[25,-32],[34,-21],[-34,-21]],'#492365');
  line(c,-22,-30,21,-30,'#b966ff',2);line(c,-35,-20,35,-20,'#f6b6ec',1);
  poly(c,[[-49,-17],[49,-17],[61,-4],[55,14],[-55,14],[-61,-4]],'#ed367c');
  poly(c,[[-42,-12],[42,-12],[53,-3],[-53,-3]],'#ff87be');
  rect(c,-60,-4,120,9,'#7b1d66');rect(c,-55,5,110,13,'#b22661');
  rect(c,-53,6,33,6,'#37072e');rect(c,20,6,33,6,'#37072e');
  rect(c,-51,7,29,4,'#ff514e');rect(c,22,7,29,4,'#ff514e');
  rect(c,-49,7,24,1,'#ffe3a7');rect(c,25,7,24,1,'#ffe3a7');
  for(let i=-1;i<=1;i++)rect(c,-8+i*6,8,4,5,'#2b1946');
  rect(c,-18,17,36,4,'#19112f');rect(c,-9,18,18,2,'#fdd57b');
  poly(c,[[-55,18],[55,18],[46,27],[-46,27]],'#25142e');line(c,-45,24,45,24,'#7356aa',2);
  rect(c,-45,-20,90,3,'#fff1ba');rect(c,-53,-22,106,3,'#f872ad');
  if(Math.sin(t*15)>.2){rect(c,-38,29,11,2,'#eb6d95');rect(c,27,29,11,2,'#eb6d95');}
  c.restore();
 }
 function highway(c,t){
  for(let y=0;y<112;y+=4){
   const p=y/112;rect(c,0,y,W,4,'rgb('+Math.round(16+77*p)+','+Math.round(11+11*p)+','+Math.round(42+52*p)+')');
  }
  stars(c,t*.8,65);
  const sx=192,sy=72,r=49;
  // Horizontal sunset stripes, cut into a circular silhouette.
  for(let dy=-r;dy<=r;dy++){
   const dx=Math.floor(Math.sqrt(r*r-dy*dy));
   if(dy>5&&mod(dy,7)>=4)continue;
   const p=(dy+r)/(2*r),color='rgb(255,'+Math.round(215-128*p)+','+Math.round(110+4*p)+')';
   rect(c,sx-dx,sy+dy,2*dx+1,1,color);
  }
  skyline(c,t,105,30,86,'#392653',3);
  skyline(c,t,111,22,57,'#211c42',7);
  rect(c,0,112,W,104,'#100c25');
  const center=192+Math.sin(t*.56)*15,hy=112;
  poly(c,[[center-16,hy],[center+16,hy],[370,216],[14,216]],'#2b183d');
  poly(c,[[center-11,hy],[center+11,hy],[349,216],[35,216]],'#160f2c');
  line(c,center-16,hy,14,216,'#ff449c',2);line(c,center+16,hy,370,216,'#ff449c',2);
  line(c,center-11,hy,35,216,'#4ef0dd',1);line(c,center+11,hy,349,216,'#4ef0dd',1);
  // Perspective road dashes and moving roadside markers.
  for(let i=0;i<12;i++){
   const z=mod(i/12+t*.64,1),p=z*z,y=hy+104*p,half=11+(157-11)*p;
   const next=Math.min(1,z+.041),q=next*next,y2=hy+104*q,half2=11+(157-11)*q;
   const cx=center+(192-center)*p,cx2=center+(192-center)*q;
   for(const lane of [-.31,.31]){
    const x=cx+half*lane,x2=cx2+half2*lane,w=1+3*p;
    poly(c,[[x-w/2,y],[x+w/2,y],[x2+w/2+1,y2],[x2-w/2-1,y2]],'#ffdaaa');
   }
   if(i%2===0){
    for(const side of [-1,1]){
     const xx=cx+side*(half+8+10*p),h=2+16*p;
     rect(c,xx-1,y-h,2+2*p,h,'#613b8a');rect(c,xx-2,y-h,4+3*p,2,'#ff70cd');
    }
   }
  }
  // The roadsides have a receding grid, not actual game assets.
  for(let i=0;i<8;i++){
   const z=mod(i/8+t*.48,1),p=z*z,y=hy+104*p,half=17+160*p,cx=center+(192-center)*p;
   line(c,0,y,Math.max(0,cx-half-6),y,'#562660');
   line(c,Math.min(W,cx+half+6),y,W,y,'#562660');
  }
  car(c,192+Math.sin(t*1.45)*9,173+Math.sin(t*8)*.8,t);
 }
 function marqueeLines(name){
  const words=name.toUpperCase().split(/\s+/),parts=[];let line='';
  for(const word of words){if((line+' '+word).trim().length>13&&line){parts.push(line);line=word;}else line=(line+' '+word).trim();}
  if(line)parts.push(line);
  if(parts.length>2)return [parts[0],parts.slice(1).join(' ')];
  return parts;
 }
 function cabinet(c,x,game,hue,t,focus){
  const y=49,x0=Math.round(x),w=76,h=147,neon=colors[hue%colors.length];
  c.save();c.translate(x0,y);
  // Distinct silhouette and chunky illuminated frame.
  if(focus){rect(c,-6,h-4,w+15,7,'#21465e');rect(c,-3,h-2,w+9,3,neon);}
  poly(c,[[4,7],[14,0],[w-2,0],[w+9,11],[w+9,h-4],[w-1,h+2],[2,h+2]],'#100d25');
  poly(c,[[w-1,0],[w+9,11],[w+9,h-4],[w-1,h+2]],'#272048');
  rect(c,5,0,w-6,7,neon);rect(c,3,7,w-4,139,'#24213c');
  rect(c,3,7,4,139,neon);rect(c,w-6,7,4,139,neon);
  rect(c,9,9,w-17,22,'#080a17');rect(c,10,10,w-19,20,'#292341');
  rect(c,10,10,w-19,2,neon);
  const title=marqueeLines(game.name||'ARCADE');
  if(title.length===1)label(c,title[0],w/2,21,9,'#fff1e0',w-20);
  else{label(c,title[0],w/2,17,8,'#fff1e0',w-20);label(c,title[1],w/2,25,8,'#fff1e0',w-20);}
  rect(c,10,34,w-19,49,'#050712');rect(c,13,37,w-25,43,'#0e1a2c');
  // Abstract CRT animation only; it deliberately does not reproduce the named game.
  c.save();c.beginPath();c.rect(13,37,w-25,43);c.clip();
  const phase=mod(t*15+hue*11,42);
  for(let i=0;i<7;i++){
   const yy=37+mod(i*7+phase,43),xx=13+mod(i*11+hue*13,43);
   rect(c,xx,yy,3+(i%3)*2,2,i%2?neon:'#53699a');
  }
  const pulse=5+Math.round(3*Math.sin(t*3+hue));
  rect(c,36-pulse,57-pulse,pulse*2,1,neon);rect(c,36-pulse,57+pulse,pulse*2,1,neon);
  rect(c,36-pulse,57-pulse,1,pulse*2,neon);rect(c,36+pulse,57-pulse,1,pulse*2,neon);
  for(let yy=38;yy<80;yy+=4)rect(c,13,yy,w-25,1,'#07101e');
  c.restore();
  poly(c,[[8,86],[w-8,86],[w-2,100],[3,100]],'#4a315d');
  line(c,6,99,w-5,99,neon,1);
  rect(c,19,85,3,9,'#bcd2ee');disc(c,20,84,4,'#ee5086');
  for(let k=0;k<3;k++){disc(c,43+k*8,94,3,k%2?neon:'#ffdf95');rect(c,42+k*8,92,2,1,'#fff');}
  rect(c,9,104,w-18,35,'#16132d');rect(c,17,108,w-34,26,'#252044');
  rect(c,29,112,17,15,'#080b17');rect(c,32,114,5,5,'#e16d59');
  rect(c,40,114,3,7,'#b7c2e3');rect(c,32,123,11,2,neon);
  rect(c,4,h-5,w-7,4,'#080911');rect(c,8,h+1,14,4,'#060711');rect(c,w-22,h+1,14,4,'#060711');
  c.restore();
 }
 function parade(c,t,s){
  rect(c,0,0,W,H,'#08091d');
  for(let y=0;y<150;y+=8)rect(c,0,y,W,8,'rgb('+Math.round(14+y/12)+','+Math.round(13+y/18)+','+Math.round(37+y/5)+')');
  const off=mod(t*14,72);
  for(let i=-1;i<8;i++){const x=i*72-off;rect(c,x,8,46,4,'#673e96');rect(c,x+2,9,42,1,'#ff8fe5');}
  line(c,0,38,W,38,'#563170',2);line(c,0,40,W,40,'#e84e9a');
  rect(c,0,172,W,44,'#110f28');
  for(let i=-4;i<=4;i++)line(c,192+i*19,172,192+i*94,216,'#403060');
  for(const y of [180,194,214])line(c,0,y,W,y,'#563478');
  const pitch=105,scroll=t*54,nearest=Math.floor(scroll/pitch+.5),lo=Math.floor(scroll/pitch)-2;
  for(let i=lo;i<=lo+5;i++){
   const game=s.games[mod(s.offset+i,s.games.length)],x=192-38+i*pitch-scroll;
   cabinet(c,x,game,mod(s.offset+i,colors.length),t,i===nearest);
  }
  // Edge glows add depth without loading any external images.
  rect(c,0,0,2,H,'#57c4de');rect(c,W-2,0,2,H,'#eb54bb');
  const game=s.games[mod(s.offset+nearest,s.games.length)];
  if(s.caption&&s.caption.textContent!==game.name)s.caption.textContent=game.name;
 }
 const bumpers=[{x:139,y:75,c:'#ff74b9'},{x:242,y:69,c:'#65f6e0'},{x:193,y:115,c:'#ffda72'}];
 // An authored, repeating demo trajectory, not simulated play or real scores.
 const route=[
  [0,306,188],[.8,304,27],[1.25,258,69],[1.67,154,75],[2.05,111,96],[2.58,193,132],
  [3.23,255,147],[3.78,216,178],[4.08,207,188],[4.45,228,157],[5.12,242,85],[5.59,193,99],
  [6.1,139,91],[6.48,96,45],[7.0,125,61],[7.43,193,99],[8.03,258,69],[8.52,285,104],
  [9.08,252,160],[9.55,198,191],[10.02,167,183],[10.52,139,91],[10.95,193,132],[11.36,282,179],[12,306,188]
 ];
 function ballAt(time){
  const t=mod(time,12);
  let j=1;while(j<route.length-1&&route[j][0]<t)j++;
  const [a,x,y]=route[j-1],[b,xx,yy]=route[j],f=(t-a)/(b-a);
  return {x:x+(xx-x)*f,y:y+(yy-y)*f};
 }
 function bumper(c,b,lit){
  disc(c,b.x,b.y,19,'#13152a');disc(c,b.x,b.y,17,lit?'#fff6be':b.c);
  disc(c,b.x,b.y,14,'#33234d');disc(c,b.x,b.y,11,lit?b.c:'#7861ab');
  disc(c,b.x,b.y,7,lit?'#fff': '#c3d3ef');
  rect(c,b.x-4,b.y-8,8,2,'#f5e9ff');rect(c,b.x-9,b.y+12,18,2,b.c);
 }
 function spark(c,b,t){
  const z=mod(t*.9,1);
  for(let i=0;i<10;i++){
   const a=i*Math.PI/5+t*.1,r=19+z*13,xx=b.x+Math.cos(a)*r,yy=b.y+Math.sin(a)*r;
   line(c,xx,yy,xx+Math.cos(a)*5,yy+Math.sin(a)*5,i%2?'#fff5ac':b.c,2);
  }
 }
 function flipper(c,x,y,side,angle){
  c.save();c.translate(x,y);c.scale(side,1);c.rotate(angle);
  poly(c,[[-6,-5],[24,-6],[33,-2],[30,4],[0,6],[-6,3]],'#b3dbff');
  poly(c,[[-5,-3],[24,-4],[31,-1],[28,3],[0,4]],'#74a3e1');
  line(c,-4,-4,25,-5,'#ff7ee0',2);disc(c,0,0,4,'#f0eeff');c.restore();
 }
 function pinball(c,t){
  rect(c,0,0,W,H,'#070b1b');
  // A luminous original cabinet playfield set into an angled frame.
  poly(c,[[64,1],[320,1],[357,213],[26,213]],'#24133e');
  poly(c,[[72,6],[312,6],[346,207],[38,207]],'#64e3e6');
  poly(c,[[77,11],[307,11],[339,202],[45,202]],'#171b38');
  poly(c,[[89,17],[295,17],[324,193],[60,193]],'#19233f');
  poly(c,[[192,22],[223,92],[208,97],[239,159],[193,142],[171,186],[170,124],[138,120]],'#45346d');
  for(let i=0;i<8;i++){
   const y=34+i*20;line(c,80-i*3,y,300+i*3,y,'#2d3255');
  }
  line(c,88,23,68,173,'#ff69c9',2);line(c,296,23,316,173,'#ff69c9',2);
  line(c,303,25,327,192,'#9ae5f6',2);line(c,311,23,335,194,'#6788c4',1);
  // Top targets, slingshots, guide rails and lane lights.
  for(let i=0;i<5;i++){rect(c,116+i*32,26,22,7,'#293c65');rect(c,119+i*32,28,16,3,colors[i]);}
  poly(c,[[82,119],[125,155],[99,175],[76,158]],'#3c2556');line(c,83,119,125,155,'#ff73c7',2);line(c,125,155,99,175,'#ff73c7',2);
  poly(c,[[302,119],[259,155],[285,175],[308,158]],'#3c2556');line(c,301,119,259,155,'#67efdf',2);line(c,259,155,285,175,'#67efdf',2);
  for(let i=0;i<5;i++){disc(c,145+i*23,154,3,mod(Math.floor(t*2)+i,5)===0?'#ffeb9d':'#536491');}
  line(c,105,183,137,196,'#c99af9',3);line(c,279,183,247,196,'#c99af9',3);
  rect(c,173,199,38,9,'#060b18');line(c,174,199,210,199,'#7959b2',1);
  const offsets=t<2.7?[0]:t<6?[0,3.72]:[0,3.72,7.16];
  const balls=offsets.map(shift=>ballAt(t+shift));
  for(const b of bumpers){
   const hit=balls.some(p=>Math.hypot(p.x-b.x,p.y-b.y)<23);
   if(hit)spark(c,b,t);
   bumper(c,b,hit);
  }
  const flipping=balls.some(p=>p.y>172&&p.x>125&&p.x<256);
  flipper(c,141,187,1,flipping?-.43:.31);flipper(c,243,187,-1,flipping?-.43:.31);
  for(let i=0;i<balls.length;i++){
   for(let k=4;k>=1;k--){
    const p=ballAt(t+offsets[i]-k*.031);disc(c,p.x,p.y,Math.max(1,4-k*.6),k>2?'#4d5178':'#8998c7');
   }
   const p=balls[i];disc(c,p.x+2,p.y+3,5,'#080b19');disc(c,p.x,p.y,5,'#aab9da');
   disc(c,p.x-1,p.y-1,3,'#f4f9ff');rect(c,p.x-2,p.y-3,2,1,'#fff');
  }
  // Explicit demo status, not a fabricated player score.
  rect(c,13,13,49,26,'#151829');line(c,15,14,59,14,'#a67cff');
  label(c,'DEMO',37,23,9,'#b9a7eb');label(c,balls.length>1?'MULTI':'READY',37,32,8,'#ffde83');
  rect(c,325,12,45,26,'#151829');line(c,327,13,368,13,'#6fe9da');
  label(c,'BALLS',347,22,8,'#adf4f1');label(c,String(balls.length),347,32,11,'#fff0a4');
 }
 const paint={'neon-highway':highway,'cabinet-parade':parade,'pinball-frenzy':pinball};
 function draw(s,t){
  s.context.imageSmoothingEnabled=false;
  paint[s.mode](s.context,t,s);
 }
 function tick(now){
  const s=active;frame=null;
  if(!s||overlay.hidden||document.hidden||overlay.dataset.attractMode!==s.mode||motion.matches)return;
  const elapsed=(now-s.started)/1000;
  // Deliberately cap work to ~24fps; one active animation, fixed low resolution.
  const f=Math.floor(elapsed*FPS);
  if(f!==s.lastFrame){s.lastFrame=f;draw(s,Math.max(0,f/FPS));}
  if(active===s)frame=requestAnimationFrame(tick);
 }
 function stop(){
  if(frame!==null)cancelAnimationFrame(frame);frame=null;
  if(active?.caption)active.caption.textContent='';
  active=null;
 }
 function begin(mode){
  stop();if(!modes.has(mode)||overlay.hidden||document.hidden)return;
  const stage=overlay.querySelector('[data-attract-stage="'+mode+'"]'),canvas=stage?.querySelector('canvas');
  if(!canvas)return;
  const context=canvas.getContext('2d',{alpha:false});if(!context)return;
  canvas.width=W;canvas.height=H;
  const s={mode,context,started:performance.now(),lastFrame:-1,caption:stage.querySelector('.attract-retro-caption')};
  if(mode==='cabinet-parade'){
   const projected=window.arcadeAttractExtras?.cabinetGames?.()||[];
   s.games=Array.isArray(projected)?projected.filter(g=>typeof g?.name==='string'&&g.name.trim()).map(g=>({name:g.name.slice(0,80)})):[];
   if(!s.games.length)s.games=[{name:'ARCADE'}];
   s.offset=mod(cabinetOffset,s.games.length);cabinetOffset=mod(cabinetOffset+6,s.games.length);
  }
  active=s;
  draw(s,motion.matches?(mode==='pinball-frenzy'?1.5:0):0);
  if(!motion.matches)frame=requestAnimationFrame(tick);
 }
 function motionChanged(){
  if(!active)return;
  if(frame!==null)cancelAnimationFrame(frame);frame=null;
  if(motion.matches)draw(active,active.mode==='pinball-frenzy'?1.5:0);
  else{active.started=performance.now();active.lastFrame=-1;draw(active,0);frame=requestAnimationFrame(tick);}
 }
 if(motion.addEventListener)motion.addEventListener('change',motionChanged);else motion.addListener?.(motionChanged);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
 window.addEventListener('pagehide',stop);
 window.arcadeAttractRetro=Object.freeze({begin,stop});
})();
