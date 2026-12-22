const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {today,easternDay}=require('../birthday-spotlight.js');
const config={effective_from:'2026-12-11',birthdays:{AAA:'12-22',BBB:'12-22',CCC:'02-29',DDD:'07-04',BAD:'99-99','<script>':'12-22'}};
assert.deepEqual(today(config,new Date('2026-12-22T04:59:59Z')),[]);
assert.deepEqual(today(config,new Date('2026-12-22T05:00:00Z')),['AAA','BBB']);
assert.deepEqual(today(config,new Date('2026-12-23T04:59:59Z')),['AAA','BBB']);
assert.deepEqual(today(config,new Date('2026-12-23T05:00:00Z')),[]);
assert.deepEqual(today(config,new Date('2027-07-04T03:59:59Z')),[]);
assert.deepEqual(today(config,new Date('2027-07-04T04:00:00Z')),['DDD']);
assert.deepEqual(today(config,new Date('2028-02-29T12:00:00Z')),['CCC']);
assert.deepEqual(today(config,new Date('2027-02-28T12:00:00Z')),[]);
assert.deepEqual(today(config,new Date('2025-12-22T12:00:00Z')),[]);
assert.deepEqual(today(null,new Date('2026-12-22T12:00:00Z')),[]);
assert.deepEqual(today({effective_from:'bad',birthdays:config.birthdays},new Date('2026-12-22T12:00:00Z')),[]);
assert.equal(easternDay(new Date('2028-11-05T05:00:00Z')),'2028-11-05');
class Elem extends EventTarget {
 constructor(tag='div'){super();this.tag=tag;this.children=[];this.hidden=false;this.textContent='';this.open=false;}
 append(...x){this.children.push(...x)} replaceChildren(...x){this.children=x}
 setAttribute(){} showModal(){this.open=true} close(){this.open=false}
 get allText(){return this.textContent+this.children.map(x=>x.allText).join(' ')}
}
(async()=>{
 const home=new Elem(),screen=new Elem(),host=new Elem(),body=new Elem();
 let current=new Date('2026-12-22T12:00:00Z'),interval,requests=0;
 class Clock extends Date{constructor(...args){super(...(args.length?args:[current.getTime()]))}static now(){return current.getTime()}}
 const window=new EventTarget(),document=new EventTarget();
 document.getElementById=id=>id==='birthday-spotlight'?home:id==='attract-birthday-cards'?screen:null;
 document.createElement=tag=>new Elem(tag);document.body=body;
 const ctx={window,document,Date:Clock,Intl,fetch:async(url,opts)=>{assert.equal(url,'./player-birthdays.json');assert.equal(opts.cache,'no-store');requests++;return {ok:true,json:async()=>config}},setInterval:fn=>{interval=fn}};
 vm.runInNewContext(fs.readFileSync('birthday-spotlight.js','utf8'),ctx);
 await new Promise(r=>setImmediate(r));
 assert.equal(home.hidden,false);assert.equal(home.children.length,2);assert.equal(home.children[0].children[0].className,'birthday-confetti');assert.equal(home.children[0].children[0].children.length,24);assert.equal(home.children[0].children[1].children[1].className,'birthday-pixel-cake');assert.match(home.allText,/HAPPY BIRTHDAY, AAA!/);assert(!home.allText.includes('DDD'));
 assert(window.arcadeBirthdaySpotlight.renderAttract());assert.equal(screen.children.length,2);assert.equal(screen.children[0].children[0].children.length,24);
 assert(!window.arcadeBirthdaySpotlight.renderAttract(9500,new Clock('2026-12-23T04:59:55Z')));
 window.arcadeBirthdaySpotlight.mountPreview(host);assert.equal(host.children.length,0);
 const verified=new Event('arcade-verified-admin-changed');verified.detail={verified:true};window.dispatchEvent(verified);
 window.arcadeBirthdaySpotlight.mountPreview(host);host.children[0].children[1].dispatchEvent(new Event('click'));assert(body.children[0].open);assert.match(body.children[0].allText,/SAMPLE ONLY/);assert.equal(body.children[0].children[0].children[1].children[1].className,'birthday-pixel-cake');
 const revoked=new Event('arcade-verified-admin-changed');revoked.detail={verified:false};window.dispatchEvent(revoked);assert.equal(body.children[0].open,false);
 current=new Clock('2026-12-23T05:00:00Z');interval();assert(home.hidden);assert(!window.arcadeBirthdaySpotlight.renderAttract());assert.equal(screen.children.length,0);
 await new Promise(r=>setImmediate(r));assert(home.hidden);assert.equal(requests,2);
 const html=fs.readFileSync('index.html','utf8'),attract=fs.readFileSync('attract-mode.js','utf8');
 assert(html.includes('id="birthday-spotlight"')&&html.includes('data-attract-stage="birthday"'));
 assert(attract.includes("candidate.dataset.attractStage==='birthday'&&!window.arcadeBirthdaySpotlight?.renderAttract"));
 const css=fs.readFileSync('birthday-spotlight.css','utf8');assert(css.includes('@media(prefers-reduced-motion:reduce)'));assert(css.includes('pointer-events:none'));assert(css.includes('birthday-pixel-cake::before'));
 console.log('Birthday date, same-day roster, DST, leap-day consistency, midnight, portrait card, preview authorization/revocation and Attract gate passed');
})().catch(e=>{console.error(e);process.exitCode=1});
