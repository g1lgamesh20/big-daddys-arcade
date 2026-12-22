const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {today,birthdayWeek,easternDay}=require('../birthday-spotlight.js');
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
const week=(iso,cfg=config)=>birthdayWeek(cfg,new Date(iso)).map(({name,offset})=>[name,offset]);
assert.deepEqual(week('2026-12-19T04:59:59Z'),[]);
for(let offset=-3;offset<=3;offset++){
 const instant=new Date(Date.UTC(2026,11,22+offset,12)).toISOString();
 assert.deepEqual(week(instant),[['AAA',offset],['BBB',offset]]);
}
assert.deepEqual(week('2026-12-26T05:00:00Z'),[]);
const newYear={effective_from:'2026-12-11',birthdays:{AAA:'01-01',BBB:'12-31'}};
assert.deepEqual(week('2026-12-29T12:00:00Z',newYear),[['BBB',-2],['AAA',-3]]);
assert.deepEqual(week('2027-01-03T12:00:00Z',newYear),[['AAA',2],['BBB',3]]);
assert.deepEqual(week('2027-01-05T12:00:00Z',newYear),[]);
const dst={effective_from:'2026-12-11',birthdays:{AAA:'03-14'}};
assert.deepEqual(week('2027-03-14T04:59:59Z',dst),[['AAA',-1]]);
assert.deepEqual(week('2027-03-14T05:00:00Z',dst),[['AAA',0]]);
assert.deepEqual(week('2027-03-17T04:00:00Z',dst),[['AAA',3]]);
assert.deepEqual(week('2027-03-18T04:00:00Z',dst),[]);
assert.deepEqual(week('2027-02-28T12:00:00Z'),[]);
assert.deepEqual(week('2028-02-26T12:00:00Z'),[['CCC',-3]]);
assert.deepEqual(week('2028-03-03T12:00:00Z'),[['CCC',3]]);
assert.deepEqual(week('2028-03-04T12:00:00Z'),[]);
assert.deepEqual(week('2026-12-11T12:00:00Z',{effective_from:'2026-12-11',birthdays:{AAA:'12-10'}}),[]);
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
 assert(window.arcadeBirthdaySpotlight.renderAttract());assert.equal(screen.children.length,1);assert.match(screen.allText,/HAPPY BIRTHDAY, AAA!/);assert.equal(screen.children[0].children[0].children.length,24);assert(window.arcadeBirthdaySpotlight.renderAttract());assert.match(screen.allText,/HAPPY BIRTHDAY, BBB!/);
 assert(!window.arcadeBirthdaySpotlight.renderAttract(9500,new Clock('2026-12-23T04:59:55Z')));
 window.arcadeBirthdaySpotlight.mountPreview(host);assert.equal(host.children.length,0);
 const verified=new Event('arcade-verified-admin-changed');verified.detail={verified:true};window.dispatchEvent(verified);
 window.arcadeBirthdaySpotlight.mountPreview(host);host.children[0].children[1].dispatchEvent(new Event('click'));assert(body.children[0].open);assert.match(body.children[0].allText,/SAMPLE ONLY/);assert.equal(body.children[0].children[0].children[1].children[1].className,'birthday-pixel-cake');
 const revoked=new Event('arcade-verified-admin-changed');revoked.detail={verified:false};window.dispatchEvent(revoked);assert.equal(body.children[0].open,false);
 current=new Clock('2026-12-19T05:00:00Z');interval();assert(!home.hidden);assert.match(home.allText,/HAPPY EARLY BIRTHDAY/);assert.match(home.allText,/BIRTHDAY IN 3 DAYS/);assert(!home.allText.includes('score today'));
 current=new Clock('2026-12-23T05:00:00Z');interval();assert(!home.hidden);assert.match(home.allText,/HAPPY BELATED BIRTHDAY/);assert.match(home.allText,/BIRTHDAY WAS 1 DAY AGO/);assert(!home.allText.includes('score today'));assert(window.arcadeBirthdaySpotlight.renderAttract());
 await new Promise(r=>setImmediate(r));assert(!home.hidden);
 current=new Clock('2026-12-26T05:00:00Z');interval();assert(home.hidden);assert(!window.arcadeBirthdaySpotlight.renderAttract());assert.equal(screen.children.length,0);
 await new Promise(r=>setImmediate(r));assert(home.hidden);
 const html=fs.readFileSync('index.html','utf8'),attract=fs.readFileSync('attract-mode.js','utf8');
 assert(html.includes('id="birthday-spotlight"')&&html.includes('data-attract-stage="birthday"'));
 assert(attract.includes("candidate.dataset.attractStage==='birthday'&&!window.arcadeBirthdaySpotlight?.renderAttract"));
 const css=fs.readFileSync('birthday-spotlight.css','utf8');assert(css.includes('@media(prefers-reduced-motion:reduce)'));assert(css.includes('pointer-events:none'));assert(css.includes('birthday-pixel-cake::before'));
 console.log('Birthday week, exact 7-day boundaries, New Year, DST, leap-day consistency, phase wording, overlapping Attract rotation, preview and celebration effects passed');
})().catch(e=>{console.error(e);process.exitCode=1});
