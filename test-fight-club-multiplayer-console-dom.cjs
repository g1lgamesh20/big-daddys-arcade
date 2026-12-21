const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(__dirname+'/fight-club-console.js','utf8');
class Element {
 constructor(tag){this.tag=tag;this.children=[];this.style={};this.attributes={};this._text='';this.value='';}
 set textContent(x){this._text=String(x);this.children=[];}
 get textContent(){return this._text+this.children.map(x=>x.textContent).join(' ');}
 append(...xs){this.children.push(...xs);}
 replaceChildren(...xs){this.children=xs;this._text='';}
 setAttribute(k,v){this.attributes[k]=v;}
}
const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{
 const {buildMultiplayerRecord}=await import('./supabase/functions/fight-club-event/multiplayer-selection.mjs');
 const catalog=require('./fight-club-multiplayer-catalog.json');
 const players=['DON','FO','GPS','KAK','POD','VJG','RDG','SPC'];
 const record=(name,format,n)=>{
   const game=catalog.games.find(g=>g.name===name);
   const profile=game.profiles.find(p=>p.format===format&&p.attendance.includes(n)&&p.readiness==='dry_run');
   return buildMultiplayerRecord({game,profile:{...profile,production_enabled:true},attendance:n},players.slice(0,n),x=>x);
 };
 const week='2026-12-17';
 class FakeDate extends Date {constructor(...a){super(...(a.length?a:['2026-12-20T18:00:00Z']));}}
 const legacy={event_id:'king',event_name:'King of the Arcade',status:'completed',order:players.slice(0,6),participants:players.slice(0,6),teams:[],games:[{name:'Joust'}],winner:'DON',winners:['DON']};
 const monster=record('Rampage','themed_battles',6);
 const host=new Element('main');host.hidden=true;
 const listeners={},calls=[],pending=[];
 let event={week,revision:1,record:legacy},authorized=true,authChange;
 const res=(data,ok=true)=>({ok,json:async()=>data});
 const context={Date:FakeDate,Intl,console,Event:class{constructor(type){this.type=type;}},setInterval(){},setTimeout:fn=>fn(),alert:x=>{throw Error(x)},confirm:()=>true,
 document:{getElementById:()=>host,createElement:t=>new Element(t),addEventListener(){}},
 fetch:async(url,opt={})=>{
  if(url.startsWith('./legends'))return res({standings:players.map(player=>({player}))});
  if(!opt.body)return res({ok:true,events:[event]});
  const b=JSON.parse(opt.body);calls.push(b);
  if(b.action==='authorize')return res({ok:true,operator:authorized});
  if(b.action==='eligible')return new Promise(resolve=>pending.push({b,resolve}));
  if(b.action==='replay')event.record.bonus_rounds=[monster];
  if(['bonus_finish','bonus_correct'].includes(b.action)){monster.status='completed';monster.winner=b.winner;monster.winners=monster.teams.find(t=>t.id===b.winner).players;}
  if(b.action==='correct'){event.record.winner=b.winner;event.record.winners=[b.winner];}
  if(b.action==='end_night')event.record.replay_closed=true;
  event={...event,revision:event.revision+1};return res({ok:true,event});
 }};
 context.window=context;context.addEventListener=(k,fn)=>listeners[k]=fn;context.dispatchEvent=()=>{};
 context.arcadeThursdayChampion={event:'fight_club',week};
 vm.runInNewContext(source,context);
 const all=(tag,root=host)=>[...(root.tag===tag?[root]:[]),...root.children.flatMap(c=>all(tag,c))];
 const btn=(label)=>all('button').find(b=>b.textContent.trim()===label);
 const click=async label=>{const b=btn(label);assert.ok(b,'button '+label);assert.equal(b.disabled,false);b.onclick();await tick();};
 const respond=async(i,ok=true)=>{const {b,resolve}=pending[i];const n=b.attendance;resolve(res({ok,choices:[{id:'king',label:'King of the Arcade'},...(n===6?[{id:'themed_battles',label:'Themed Battles'}]:n===4?[{id:'multiplayer_frenzy',label:'Multiplayer Frenzy'}]:[])],same_available:n===6},ok));await tick();};
 const labels=()=>all('option').map(x=>x.textContent);
 await tick();assert.match(host.textContent,/King of the Arcade/);assert.equal(all('button').length,0);
 context.arcadeMountFightClubAuth({auth:{getSession:async()=>({data:{session:{access_token:'fake'}}}),onAuthStateChange:fn=>authChange=fn}});
 await tick();await listeners.focus();await tick();
 assert.ok(btn('CONFIRM FELLOWSHIP ATTENDANCE'));
 await click('PLAY AGAIN');assert.equal(pending[0].b.attendance,6);await respond(0);assert.ok(btn('SAME EVENT — NEW GAMES'));
 await click('POD');await click('VJG');assert.equal(pending[1].b.attendance,5);assert.equal(pending[2].b.attendance,4);
 await respond(2);await respond(1);assert.deepEqual(labels(),['King of the Arcade','Multiplayer Frenzy']);assert.ok(!btn('SAME EVENT — NEW GAMES'));
 await click('POD');await respond(3,false);assert.ok(!btn('RANDOM EVENT'));await click('RETRY EVENT CHOICES');await respond(4);
 await click('VJG');await respond(5);const select=all('select')[0];select.value='themed_battles';select.onchange();
 await click('CHOOSE EVENT');assert.match(host.textContent,/Monster Bash/);assert.match(host.textContent,/Heat 1: DON \(George\) \/ FO \(Lizzie\) \/ GPS \(Ralph\)/);
 await click('Team George — DON / KAK');assert.match(host.textContent,/WINNER: Team George/);
 await click('Team Lizzie — FO / POD');assert.match(host.textContent,/WINNER: Team Lizzie/);
 await click('FO');assert.match(host.textContent,/OFFICIAL CHAMPION: FO/);
 await click('END FIGHT CLUB');assert.ok(!btn('PLAY AGAIN'));assert.match(host.textContent,/Fight Club has ended for tonight/);
 assert.ok(calls.some(c=>c.action==='replay'&&c.mode==='choose'&&c.players.length===6&&c.event_id==='themed_battles'));
 assert.ok(calls.some(c=>c.action==='bonus_finish'&&c.winner==='team1'));
 assert.ok(calls.some(c=>c.action==='bonus_correct'&&c.winner==='team2'));
 authorized=false;authChange();await tick();
 for(const [r,expected] of [[record('Mario Bros.','co_op',4),'Teams'],[record('Mario Bros.','frenemies',4),'Opening groups'],[record('Warlords','multiplayer_frenzy',4),'Four-Way Frenzy'],[record('Pong Doubles','head_to_head',4),'2 vs. 2'],[record('Gauntlet','themed_battles',8),'Adventuring Party']]){
  event={...event,revision:event.revision+1,record:r};await listeners.focus();await tick();
  assert.ok(host.textContent.includes(expected),expected);assert.match(host.textContent,/Qualification \/ winning/);assert.equal(all('button').length,0);
 }
 console.log('Simulated DOM: legacy/fellowship, all five new formats, attendance races, retries, read-only, themed teams, bonus/official corrections and close passed');
})().catch(e=>{console.error(e);process.exitCode=1});
