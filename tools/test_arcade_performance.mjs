import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const home=fs.readFileSync(new URL('../arcade-live.js',import.meta.url),'utf8');
const worker=fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8');
const flush=()=>new Promise(r=>setImmediate(r));
function setup(){
 let clock=100000,seq=0,requests=0;const timers=new Map(),doc={hidden:false,handler:null,addEventListener(n,f){if(n==='visibilitychange')this.handler=f;},removeEventListener(n,f){if(this.handler===f)this.handler=null;}};
 const ctx={document:doc,Date:{now:()=>clock},setTimeout:(f,ms)=>{timers.set(++seq,{f,ms});return seq;},clearTimeout:id=>timers.delete(id),fetch:async(path,opts)=>{requests++;assert.match(path,/\?refresh=/);assert.equal(opts.cache,'no-store');return Response.json({awards:[]});}};
 vm.runInNewContext(home,ctx);
 return {ctx,doc,timers,requests:()=>requests,advance(ms){clock+=ms;},visibility(hidden){doc.hidden=hidden;doc.handler?.();},async fire(){const [id,t]=timers.entries().next().value;timers.delete(id);clock+=t.ms;t.f();await flush();}};
}
test('visible polling stops hidden, resumes immediately when overdue, and never overlaps',async()=>{
 const s=setup();let calls=0,release=null;
 const p=s.ctx.arcadeVisiblePoll(()=>{calls++;return new Promise(r=>release=r);},60000);
 await flush();assert.equal(calls,1);p.refresh();p.refresh();assert.equal(calls,1);
 release();await flush();assert.equal(calls,2);release();await flush();assert.equal(s.timers.size,1);
 s.visibility(true);assert.equal(s.timers.size,0);s.advance(61000);await p.refresh();assert.equal(calls,2);
 s.visibility(false);await flush();assert.equal(calls,3);release();await flush();assert.equal(s.timers.size,1);
 await s.fire();assert.equal(calls,4);release();await flush();p.stop();assert.equal(s.timers.size,0);assert.equal(s.doc.handler,null);
});
test('initial hidden page does not fetch',async()=>{const s=setup();s.doc.hidden=true;let n=0;const p=s.ctx.arcadeVisiblePoll(()=>n++,60000);await p.initial;assert.equal(n,0);s.visibility(false);await flush();assert.equal(n,1);p.stop();});
test('one simultaneous feed download, independent response bodies, no indefinite snapshot',async()=>{
 const s=setup();const [a,b]=await Promise.all([s.ctx.arcadeReadFeed('medals.json'),s.ctx.arcadeReadFeed('medals.json')]);assert.equal(s.requests(),1);const v=await a.json();v.awards.push('local');assert.deepEqual(await b.json(),{awards:[]});await s.ctx.arcadeReadFeed('medals.json');assert.equal(s.requests(),2);await assert.rejects(s.ctx.arcadeReadFeed('other.json'));
});
test('a stalled shared feed times out and can be retried',async()=>{
 const s=setup();s.ctx.AbortController=AbortController;let calls=0;
 s.ctx.fetch=(_path,{signal})=>{calls++;return calls===1?new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(Error('aborted')))):Promise.resolve(Response.json({ok:true}));};
 const failed=assert.rejects(s.ctx.arcadeReadFeed('medals.json'),/aborted/);
 await flush();assert.equal(s.timers.size,1);await s.fire();await failed;
 assert.deepEqual(await (await s.ctx.arcadeReadFeed('medals.json')).json(),{ok:true});assert.equal(calls,2);assert.equal(s.timers.size,0);
});
function workerSetup({networkFails=false,cacheFails=false}={}){
 const events={},network={ok:true,type:'basic',clone(){return this;}},offline={offline:true},counts={put:0,match:0,open:0,fetch:0};const cache={async put(){counts.put++;if(cacheFails)throw Error('quota');},async match(){return offline;},async add(){}};
 const ctx={URL,self:{location:{origin:'https://example.test'},addEventListener:(n,f)=>events[n]=f,clients:{claim:async()=>{}},skipWaiting:async()=>{}},caches:{open:async()=>{counts.open++;return cache;},match:async()=>{counts.match++;return offline;},keys:async()=>[],delete:async()=>{}},fetch:async()=>{counts.fetch++;if(networkFails)throw Error('offline');return network;}};
 vm.runInNewContext(worker,ctx);
 const request=(path,opts={})=>{let result;events.fetch({request:{url:'https://example.test/big-daddys-arcade/'+path,method:'GET',cache:'default',mode:'same-origin',...opts},respondWith:p=>result=p});return result;};
 return {request,counts,network,offline};
}
test('no-store feeds and OneSignal workers bypass all cache operations',async()=>{const s=workerSetup();for(let i=0;i<100;i++)assert.equal(s.request('medals.json?t='+i,{cache:'no-store'}),undefined);assert.equal(s.request('OneSignalSDKWorker.js'),undefined);assert.deepEqual(s.counts,{put:0,match:0,open:0,fetch:0});});
test('successful live network response survives quota failure',async()=>{const s=workerSetup({cacheFails:true});assert.equal(await s.request('script.js'),s.network);assert.equal(s.counts.put,1);assert.equal(s.counts.match,0);});
test('offline shell still uses cached static assets',async()=>{const s=workerSetup({networkFails:true});assert.equal(await s.request('script.js'),s.offline);assert.equal(s.counts.match,1);});
