const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),test=require('node:test');
const code=fs.readFileSync('trivia-attract.js','utf8');
function setup(){
 let now=Date.parse('2026-12-22T09:00:00Z'),calls=[],response={state:'empty'},nextTimer=0;
 const timers=new Map();
 function later(fn,delay){const id=++nextTimer;timers.set(id,{fn,at:now+delay});return id;}
 function cancel(id){timers.delete(id);}
 function advance(ms){const target=now+ms;while(true){const due=[...timers].filter(([,t])=>t.at<=target).sort((a,b)=>a[1].at-b[1].at)[0];if(!due)break;timers.delete(due[0]);now=due[1].at;due[1].fn();}now=target;}
 class Clock extends Date{constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}}
 const nodes=new Map(['attract-trivia-day','attract-trivia-question','attract-trivia-answer','attract-trivia-fact','attract-trivia-answer-box','attract-trivia-fact-box','attract-trivia-guess'].map(id=>[id,{textContent:'',hidden:true}]));
 const ctx={window:{},Date:Clock,Intl,AbortController,setTimeout:later,clearTimeout:cancel,document:{getElementById:id=>nodes.get(id),querySelector:()=>({classList:{toggle(){}}})},fetch:async(url,opts)=>{calls.push({url,opts});return typeof response==='function'?response():{ok:true,json:async()=>response}}};
 vm.createContext(ctx);vm.runInContext(code,ctx);
 return {api:ctx.window.arcadeTriviaAttract,calls,nodes,advance,setTime:t=>now=Date.parse(t),setResponse:r=>response=r};
}
const yesterday={state:'yesterday',day:'2026-12-21',prompt:'Synthetic historical question?',answer:'Synthetic answer',fact:'A synthetic fact.',server_now:'2026-12-22T09:00:00Z',valid_until:'2026-12-23T05:00:00Z'};
test('approved yesterday only; public fixed GET, text only, no cache',async()=>{
 const t=setup();t.setResponse(yesterday);await t.api.prepare();assert(t.api.render(15000));
 assert.equal(t.nodes.get('attract-trivia-question').textContent,yesterday.prompt);
 assert.equal(t.nodes.get('attract-trivia-answer').textContent,'');
 assert.equal(t.nodes.get('attract-trivia-fact').textContent,'');
 assert.equal(t.nodes.get('attract-trivia-guess').hidden,false);
 t.advance(4999);assert.equal(t.nodes.get('attract-trivia-answer').textContent,'');assert.equal(t.nodes.get('attract-trivia-answer-box').hidden,true);
 t.advance(1);assert.equal(t.nodes.get('attract-trivia-answer').textContent,yesterday.answer);
 assert.equal(t.nodes.get('attract-trivia-fact').textContent,yesterday.fact);
 assert.equal(t.nodes.get('attract-trivia-guess').hidden,true);assert.equal(t.nodes.get('attract-trivia-answer-box').hidden,false);
 assert.equal(t.calls.length,1);assert.equal(t.calls[0].opts.method,'GET');assert.equal(t.calls[0].opts.cache,'no-store');assert(!t.calls[0].url.includes('?'));assert(!('body' in t.calls[0].opts));
 t.api.clear();assert.equal(t.nodes.get('attract-trivia-answer').textContent,'');assert(!t.api.render());
});
test('disabled, unplayed, wrong date, malformed and errors all skip',async()=>{
 for(const response of [{state:'empty'},{...yesterday,day:'2026-12-22'},{...yesterday,day:'2026-12-20'},{...yesterday,answer:''},{...yesterday,valid_until:'bad'},()=>({ok:false})]){
  const t=setup();t.setResponse(response);await t.api.prepare();assert(!t.api.render());assert.equal(t.nodes.get('attract-trivia-question').textContent,'');
 }
});
test('Eastern midnight expiration and reading window; DST calendar day',async()=>{
 const t=setup();t.setResponse(yesterday);await t.api.prepare();
 t.setTime('2026-12-23T04:59:50Z');assert(!t.api.render(15000));
 t.setTime('2026-12-23T05:00:01Z');assert(!t.api.render());
 const dst=setup();dst.setTime('2026-03-09T04:00:01Z');
 dst.setResponse({...yesterday,day:'2026-03-08',valid_until:'2026-03-10T04:00:00Z'});await dst.api.prepare();assert(dst.api.render(15000));
});
test('late response after attract exit is discarded; no DOM persistence',async()=>{
 const t=setup();let release;
 t.setResponse(()=>new Promise(resolve=>release=resolve));const pending=t.api.prepare();t.api.clear();release({ok:true,json:async()=>yesterday});await pending;assert(!t.api.render());assert.equal(t.nodes.get('attract-trivia-fact').textContent,'');
});

test('guess delay restarts each rotation and cancels when switching stages',async()=>{
 const t=setup();t.setResponse(yesterday);await t.api.prepare();assert(t.api.render(15000));
 t.advance(2500);t.api.hideReveal();t.advance(3000);
 assert.equal(t.nodes.get('attract-trivia-answer').textContent,'');
 assert(t.api.render(15000));t.advance(4999);assert.equal(t.nodes.get('attract-trivia-answer').textContent,'');
 t.advance(1);assert.equal(t.nodes.get('attract-trivia-answer').textContent,yesterday.answer);
 assert(t.api.render(15000));assert.equal(t.nodes.get('attract-trivia-answer').textContent,'');
 t.api.clear();t.advance(6000);assert.equal(t.nodes.get('attract-trivia-answer').textContent,'');
});
