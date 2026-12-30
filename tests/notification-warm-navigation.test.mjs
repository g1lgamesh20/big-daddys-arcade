import {test} from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';
const origin='https://g1lgamesh20.github.io',base=origin+'/big-daddys-arcade/',uid='68412b0d-d5af-4db5-9032-a35b978c3ad9';
const helper=fs.readFileSync(new URL('../notification-target.js',import.meta.url),'utf8'),worker=fs.readFileSync(new URL('../OneSignalSDKWorker.js',import.meta.url),'utf8');
function setup(clients=[]){const listeners={},ctx={URL,location:{origin},clients:{matchAll:async()=>clients},addEventListener:(k,f)=>listeners[k]=f,skipWaiting:async()=>{},importScripts:()=>{}};ctx.self=ctx;vm.createContext(ctx);vm.runInContext(helper,ctx);vm.runInContext(worker,ctx);return {ctx,async push(){let pending;listeners.push({waitUntil:p=>pending=p});await pending},async click(data){let pending;listeners.notificationclick({notification:{data},waitUntil:p=>pending=p});await pending}}}
test('all supported home routes and private Duel URLs',()=>{const {ctx}=setup();for(const name of ['achievements','medals','daily','monthly','thursday','news','community','legends-inbox'])assert.equal(ctx.arcadeNotificationTarget.resolve({notification:{data:{url:base+'#'+name}}},origin).href,base+'#'+name);assert.equal(ctx.arcadeNotificationTarget.resolve({custom:JSON.stringify({u:base+'duel.html?challenge='+uid})},origin).href,base+'duel.html?challenge='+uid);assert.equal(ctx.arcadeNotificationTarget.resolve({url:'https://evil.example/#news'},origin),null)});
test('warm window navigates and focuses without relying on page handler',async()=>{let calls=[];const client={url:base,focused:true,navigate:async u=>(calls.push(u),{focus:async()=>calls.push('focus')}),postMessage:()=>calls.push('post')};await setup([client]).click({launchURL:base+'#medals?score=123'});assert.deepEqual(calls,[base+'#medals?score=123','focus'])});
test('message fallback when navigation fails; cold start left to SDK',async()=>{let calls=[];const client={url:base,navigate:async()=>{throw Error('unsupported')},postMessage:m=>calls.push(m.click.result.url),focus:async()=>{}};await setup([client]).click({data:{url:base+'duel.html?result='+uid}});assert.deepEqual(calls,[base+'duel.html?result='+uid]);await setup([]).click({url:base+'#news'})});
test('exact destination reopens via message, unrelated site untouched',async()=>{let calls=[];let client={url:base+'#news',postMessage:m=>calls.push(m.click.result.url),focus:async()=>{},navigate:async()=>{throw Error('unexpected')}};await setup([{url:origin+'/other/',postMessage:()=>assert.fail()},client]).click({url:base+'#news'});assert.deepEqual(calls,[base+'#news'])});
const navigation=fs.readFileSync(new URL('../notification-navigation.js',import.meta.url),'utf8');
function page({hidden=false,hash='',overlay=false}={}){
 const events={},docEvents={},actions=[],nodes=new Map(),loc={origin,pathname:'/big-daddys-arcade/',hash,href:base+hash,assign:u=>actions.push(['assign',u]),reload:()=>actions.push(['reload'])};
 function node(id,extra={}){const n={hidden:true,click:()=>actions.push(['click',id]),scrollIntoView:()=>actions.push(['scroll',id]),...extra};nodes.set(id,n);return n;}
 node('arcade-news-open');node('legends-hub-entry');node('legends-feed-tab');node('legends-community-activity');
 node('achievement-showcase-dialog',{hidden:!overlay});node('achievement-showcase-close',{click:()=>{nodes.get('achievement-showcase-dialog').hidden=true;actions.push(['close','achievement']);}});
 node('arcade-duel-entry');node('arcade-attract',{hidden:true});
 const document={hidden,readyState:'complete',getElementById:id=>nodes.get(id),querySelector:()=>null,addEventListener:(k,f)=>docEvents[k]=f};
 const ctx={URL,URLSearchParams,Date,Event:class{constructor(type){this.type=type}},location:loc,document,addEventListener:(k,f)=>(events[k]??=[]).push(f),dispatchEvent:e=>{for(const fn of events[e.type]||[])fn(e)},navigator:{serviceWorker:{addEventListener:(k,f)=>events['worker:'+k]=[f]}}};
 ctx.window=ctx;vm.createContext(ctx);vm.runInContext(helper,ctx);vm.runInContext(navigation,ctx);
 return {actions,loc,ctx,document,events,show(){document.hidden=false;docEvents.visibilitychange();},hash(value){loc.hash=value;loc.href=base+value;ctx.dispatchEvent(new ctx.Event('hashchange'));},click(value){ctx.arcadeHandleNotificationClick({result:{url:base+value}});}};
}
test('hidden app defers a notification hash until the first visible resume',()=>{
 const p=page({hidden:true});p.click('#medals?score=123');p.hash('#medals?score=123');assert.equal(p.actions.length,0);
 p.show();assert.equal(p.ctx.arcadePendingMedal,'123');assert.ok(p.actions.some(x=>x[0]==='scroll'&&x[1]==='legends-community-activity'));
});
test('same target reopens after another click even while suspended',()=>{
 const p=page({hash:'#news'});assert.equal(p.actions.length,1);p.document.hidden=true;p.click('#news');assert.equal(p.actions.length,1);p.show();assert.equal(p.actions.length,2);
});
test('warm destination closes an obstructing read-only achievement overlay',()=>{
 const p=page({overlay:true});p.click('#medals?score=123');p.hash('#medals?score=123');assert.deepEqual(p.actions[0],['close','achievement']);assert.equal(p.ctx.arcadePendingMedal,'123');
});
test('resume does not reopen an already handled hash without a new click',()=>{
 const p=page({hash:'#news'});p.show();p.show();assert.equal(p.actions.length,1);
});
test('nested SDK notification data and action destinations remain restricted to the arcade',()=>{
 const {ctx}=setup();assert.equal(ctx.arcadeNotificationTarget.resolve({os_data:JSON.stringify({url:base+'#news?bulletin=1'})},origin).href,base+'#news?bulletin=1');
 assert.equal(ctx.arcadeNotificationTarget.resolve({result:{actionId:'view'},notification:{actionButtons:[{id:'view',url:base+'#medals'}],url:base+'#news'}},origin).href,base+'#medals');
});

test('push receipt wakes only visible arcade home clients without reading notification contents or navigating',async()=>{
 const got=[];
 const visible={url:base,visibilityState:'visible',postMessage:m=>got.push(m.type),navigate:()=>assert.fail(),focus:()=>assert.fail()};
 const ignored={visibilityState:'hidden',url:base,postMessage:()=>assert.fail()};
 const elsewhere={url:origin+'/other/',postMessage:()=>assert.fail()};
 const duel={url:base+'duel.html',postMessage:()=>assert.fail()};
 await setup([visible,ignored,elsewhere,duel]).push();
 assert.deepEqual(got,['arcade-notification-received']);
});

test('Moment announcement opens the private post only after Player Pass is restored',()=>{
 const cold=page({hash:'#legends-inbox?moment='+uid});assert.equal(cold.ctx.arcadePendingMoment,uid);
 const warm=page();let clicked=[];warm.ctx.__arcadeVerifiedPlayerPass={player:'DON'};warm.ctx.arcadeOpenMoments=id=>clicked.push(id);
 warm.hash('#legends-inbox?moment='+uid);assert.deepEqual(clicked,[uid]);
 warm.hash('#legends-inbox?moment=bogus');assert.deepEqual(clicked,[uid]);
});
