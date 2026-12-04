const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const path=require('node:path'),root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
const rules=scripts.find(x=>x.includes("const KEY='big-daddys-arcade-score-rules-agreed-revision-v2'"));
const coin=scripts.find(x=>x.includes('Arcade coin drop'));
const integration=fs.readFileSync(path.join(root,'player-pass-integration.js'),'utf8');
const op=integration.slice(integration.indexOf('function mountScoreRulesReset'),integration.indexOf('export async function mountArcadePlayerPass'));
let revision='11111111-1111-4111-8111-111111111111';
const key='big-daddys-arcade-score-rules-agreed-revision-v2';
function element(){const handlers={};return {hidden:false,disabled:false,checked:false,textContent:'',isConnected:true,children:[],classList:{add(){},remove(){}},addEventListener:(n,f)=>{(handlers[n]??=[]).push(f)},removeEventListener:(n,f)=>{handlers[n]=(handlers[n]||[]).filter(h=>h!==f)},dispatch:async(n,e={})=>{for(const f of handlers[n]||[])await f(e)},click(){return this.dispatch('click',{button:0,preventDefault(){this.defaultPrevented=true}})},focus(){},setAttribute(){},append(...nodes){this.children.push(...nodes)}}}
function page(store=new Map(),opts={}){
 const e=Object.fromEntries(['arcade-rules-overlay','arcade-rules-accept','arcade-rules-continue','arcade-rules-cancel','arcade-rules-reminder','arcade-rules-status','enter'].map(id=>[id,element()]));
 e['arcade-rules-overlay'].hidden=true;e.enter.href='https://example.test/hall';
 const w=element(),nav=[];w.location={assign:url=>nav.push(url)};w.setTimeout=f=>f();
 const d=element();d.getElementById=id=>e[id];d.activeElement=e.enter;
 const ctx={window:w,document:d,localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},fetch:async()=>({ok:!opts.offline,json:async()=>[{revision}]}),AbortController,setTimeout,clearTimeout};
 vm.runInNewContext(rules,ctx);vm.runInNewContext(coin,ctx);
 return {e,w,store,nav,enter:()=>e.enter.click(),agree:async()=>{e['arcade-rules-accept'].checked=true;await e['arcade-rules-accept'].dispatch('change')},visible:()=>!e['arcade-rules-overlay'].hidden};
}
test('checkbox only once; duplicate entry blocked; later entry skips on restored page',async()=>{
 const p=page();await Promise.all([p.enter(),p.enter()]);assert(p.visible());assert.equal(p.nav.length,0);
 await p.agree();assert.equal(p.nav.length,1);assert(!p.visible());assert.equal(p.store.get(key),revision);
 await p.w.dispatch('pageshow');await p.enter();assert.equal(p.nav.length,2);assert(!p.visible());
 const fresh=page(p.store);await fresh.enter();assert.equal(fresh.nav.length,1);assert(!fresh.visible());
});
test('global reset invalidates both independent device agreements',async()=>{
 const a=page(),b=page();await a.enter();await b.enter();await a.agree();await b.agree();
 revision='22222222-2222-4222-8222-222222222222';
 for(const p of [page(a.store),page(b.store)]){await p.enter();assert(p.visible());assert.equal(p.nav.length,0);await p.agree();assert.equal(p.store.get(key),revision);}
});
test('one-time button and cancel do not save, manual rules reminder works',async()=>{
 const p=page();await p.enter();await p.e['arcade-rules-cancel'].click();assert(!p.visible());assert(!p.store.has(key));assert.equal(p.nav.length,0);
 await p.enter();await p.e['arcade-rules-continue'].click();assert.equal(p.nav.length,1);assert(!p.store.has(key));
 const q=page();await q.e['arcade-rules-reminder'].click();await new Promise(r=>setImmediate(r));assert(q.visible());await q.agree();assert.equal(q.nav.length,0);assert.equal(q.store.get(key),revision);
});
test('unavailable global revision never silently trusts cached agreement',async()=>{
 const p=page(new Map([[key,revision]]),{offline:true});await p.enter();assert(p.visible());assert(p.e['arcade-rules-accept'].disabled);await p.e['arcade-rules-continue'].click();assert.equal(p.nav.length,1);
});
test('operator cancel/failed reset leave local agreement; confirmed server reset clears it',async()=>{
 let calls=0,local=0,confirmed=false,error=true;
 const host=element(),btn=element(),status=element();host.querySelector=id=>id==='#arcade-reset-score-rules'?btn:status;
 const window={confirm:()=>confirmed,arcadeResetScoreRulesAcceptance:()=>local++},supabase={from:table=>{assert.equal(table,'arcade_score_rules_state');return {update:()=>{calls++;return {eq:()=>({select:()=>({single:async()=>error?{error:'denied'}:{data:{revision}}})})}}}}};
 const dispose=vm.runInNewContext(op+'\nmountScoreRulesReset({host,supabase});',{window,supabase,host,crypto:require('node:crypto')});
 assert.equal(btn.disabled,false);
 await btn.click();assert.equal(calls,0);confirmed=true;await btn.click();assert.equal(calls,1);assert.equal(local,0);assert.match(status.textContent,/could not be confirmed/);
 error=false;await btn.click();assert.equal(calls,2);assert.equal(local,1);assert.match(status.textContent,/Reset confirmed/);
 dispose();assert(btn.disabled);await btn.click();assert.equal(calls,2);
});

test('reset is in its original top-of-room position and disabled until a verified open',async()=>{
 const markup=html.slice(html.indexOf('<template id="arcade-developer-template"'),html.indexOf('</template>',html.indexOf('<template id="arcade-developer-template"')));
 assert(markup.indexOf('id="arcade-reset-score-rules"')>0);
 assert(markup.indexOf('id="arcade-reset-score-rules"')<markup.indexOf('id="monthly-pool-manager"'));
 assert.match(markup,/id="arcade-reset-score-rules" disabled/);
 const shortcutSource=fs.readFileSync(path.join(root,'player-pass-admin-shortcut.js'),'utf8').replace('export async function','async function');
 const slot=element(),button=element(),status=element(),inner=element(),room=element(),panel=element();
 button.disabled=true;slot.querySelector=id=>id==='#arcade-reset-score-rules'?button:status;
 inner.querySelector=()=>slot;inner.scrollIntoView=()=>{};room.querySelector=()=>inner;
 room.style={setProperty(){}};room.hidden=true;inner.hidden=true;inner.open=false;
 let entry,role={iscored_handle:'DON',is_admin:true},authChange,mounted=0,disposed=0;
 const document={getElementById(id){return {'arcade-developer-template':{content:element()},'arcade-developer-control':room,'arcade-developer-control-inner':inner}[id]},createElement(){entry=element();entry.style={};entry.remove=()=>{};return entry}};
 const supabase={auth:{getSession:async()=>({data:{session:{access_token:'mock',expires_at:Date.now()/1000+1000,user:{id:'don'}}}}),getUser:async()=>({data:{user:{id:'don'}}}),onAuthStateChange(cb){authChange=cb;return {data:{subscription:{unsubscribe(){}}}}}},rpc:async()=>({data:[role]})};
 const onRoomOpened=el=>{assert.equal(el,inner);assert(inner.open);mounted++;button.disabled=false;return ()=>{disposed++;button.disabled=true}};
 const ctx={document,supabase,panel,onRoomOpened,queueMicrotask,Date};
 await vm.runInNewContext(shortcutSource+'\ninstallAdminControlRoomShortcut({supabase,controlPanel:panel,onRoomOpened});',ctx);
 assert(button.disabled);await entry.click();assert.equal(mounted,1);assert(!button.disabled);assert(!room.hidden);
 role={iscored_handle:'FO',is_admin:false};authChange();assert(button.disabled);assert.equal(disposed,1);await new Promise(r=>setImmediate(r));await entry.click();assert.equal(mounted,1);assert(room.hidden);
 role={iscored_handle:'DON',is_admin:true};authChange();await new Promise(r=>setImmediate(r));await entry.click();assert.equal(mounted,2);assert(!button.disabled);
});
