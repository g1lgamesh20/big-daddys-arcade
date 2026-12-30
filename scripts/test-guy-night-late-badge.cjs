/* Contract regression for the manual Guy Night reputation badges. No live API calls. */
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const normalize=value=>JSON.parse(JSON.stringify(value));
class Element {
 constructor(tag){this.tag=tag;this.children=[];this.options=this.children;this.value='';this.textContent='';this.isConnected=true;this.handlers={};this.style={};}
 append(...nodes){this.children.push(...nodes);if(this.tag==='select'&&!this.value&&this.children.length)this.value=this.children[0].value;}
 replaceChildren(...nodes){this.children.length=0;this.value='';this.append(...nodes);}
 setAttribute(){}
 addEventListener(name,fn){this.handlers[name]=fn;}
}
(async()=>{
 const script=read('script.js');
 const start=script.indexOf('// Guy Night reputation badges');
 const end=script.indexOf('// Player stat cards:',start);
 assert.ok(start>=0&&end>start);
 const display=vm.createContext({
  fetch:async()=>({ok:true,json:async()=>[
   {player:'AAA',badge:'late',active:true},
   {player:'BBB',badge:'late',active:false},
   {player:'CCC',badge:'unknown',active:true},
   {player:'DDD',badge:'missing',active:true}
  ]})
 });
 vm.runInContext(script.slice(start,end)+'\nglobalThis.meta=guyNightBadgeMeta;',display);
 assert.deepEqual(normalize(display.meta.late),['🐌','Unfashionably Late','For the guy who consistently arrives late.']);
 assert.deepEqual(normalize(await display.readGuyNightBadges()).map(r=>r.player),['AAA','DDD']);
 const badge=new Element('b');display.renderBadgeIcon(badge,'late','🐌',26);assert.equal(badge.textContent,'🐌');
 assert.ok(script.includes('...guyNightBadgeMeta'),'Overall Leaders must share badge metadata');
 assert.ok(script.includes("['missing','late'].includes(b.badge)"),'Independent badges remain active until removed');

 const operator=read('player-pass-integration.js');
 const begin=operator.indexOf("const weeklyPanel=document.createElement('section');");
 const finish=operator.indexOf('manualBadges.append(weeklyPanel);',begin)+'manualBadges.append(weeklyPanel);'.length;
 assert.ok(begin>=0&&finish>begin);
 const rows=[];
 for(const badge of ['scumbag','hero','missing','late'])for(const player of ['AAA','BBB'])rows.push({player,badge,active:player==='AAA'});
 const calls=[],confirmations=[];
 const ctx=vm.createContext({
  document:{createElement:tag=>new Element(tag)},
  manualBadges:new Element('section'),
  window:{prompt:()=> 'test reason',confirm:message=>{confirmations.push(message);return true;},dispatchEvent:()=>{}},
  CustomEvent:class {},
  supabase:{rpc:async(name,args)=>{
   if(name==='arcade_guy_night_badges')return {data:normalize(rows)};
   assert.equal(name,'arcade_guy_night_badge_action');
   calls.push(args);
   const target=rows.find(r=>r.player===args.p_player&&r.badge===args.p_badge);
   target.active=args.p_action==='issue';
   return {data:true};
  }}
 });
 vm.runInContext(operator.slice(begin,finish)+'\nglobalThis.controls={weeklyBadge,weeklyPlayer,weeklyIssue,weeklyRemove,weeklyHolder,refreshWeekly,weeklyOptions,weeklyButtons,actWeekly};',ctx);
 const c=ctx.controls;
 await c.refreshWeekly();
 assert.ok(c.weeklyBadge.options.some(o=>o.value==='late'&&o.textContent==='🐌 Unfashionably Late'));
 c.weeklyBadge.value='late';c.weeklyOptions();c.weeklyPlayer.value='BBB';c.weeklyButtons();
 assert.equal(c.weeklyIssue.textContent,'ASSIGN BADGE');
 await c.actWeekly('issue');
 assert.equal(confirmations.at(-1),'Assign 🐌 Unfashionably Late to BBB?');
 assert.equal(rows.filter(r=>r.badge==='late'&&r.active).length,2);
 assert.match(c.weeklyHolder.textContent,/AAA, BBB/);
 await c.actWeekly('remove');
 assert.equal(rows.filter(r=>r.badge==='late'&&r.active).length,1);
 assert.equal(rows.find(r=>r.player==='AAA'&&r.badge==='late').active,true);
 c.weeklyBadge.value='hero';c.weeklyOptions();c.weeklyPlayer.value='BBB';c.weeklyButtons();
 assert.equal(c.weeklyIssue.textContent,'REASSIGN BADGE');
 assert.equal(calls.length,2);
 console.log('PASS: late badge display, active-only projection, independent assignment/removal, existing weekly exclusivity UI');
})().catch(error=>{console.error(error);process.exitCode=1;});
