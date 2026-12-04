const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8'),script=html.match(/<script id="legends-unified-activity-script">([\s\S]*?)<\/script>/)[1];
class El {
 constructor(tag='div'){this.tagName=tag;this.dataset={};this.children=[];this.attrs={};this.hidden=false;this.isConnected=true;this.listeners={};this._text='';this.className='';this.classList={contains:k=>this.className.split(' ').includes(k),add:k=>{if(!this.classList.contains(k))this.className+=' '+k},toggle:(k,b)=>{if(b)this.classList.add(k);else this.className=this.className.split(' ').filter(x=>x!==k).join(' ')}}}
 set textContent(v){this._text=String(v);this.children=[]} get textContent(){return this._text+this.children.map(x=>x.textContent).join('')}
 append(...ns){this.children.push(...ns)} prepend(...ns){this.children.unshift(...ns)}
 replaceChildren(...ns){this.children=ns;this._text=''}
 setAttribute(k,v){this.attrs[k]=String(v)} getAttribute(k){return this.attrs[k]??null}
 removeAttribute(k){delete this.attrs[k];if(k==='data-inbox-category')delete this.dataset.inboxCategory}
 addEventListener(k,f){(this.listeners[k]??=[]).push(f)} click(){for(const f of this.listeners.click||[])f({})}
 cloneNode(deep){const n=new El(this.tagName);n.className=this.className;n.dataset={...this.dataset};n.attrs={...this.attrs};n.hidden=this.hidden;n._text=this._text;if(deep)n.children=this.children.map(x=>x.cloneNode(true));return n}
 querySelector(s){return this.querySelectorAll(s)[0]||null}
 querySelectorAll(s){const all=this.children.flatMap(x=>[x,...x.querySelectorAll('*')]);if(s==='*')return all;if(s.startsWith('.'))return all.filter(x=>x.classList.contains(s.slice(1)));if(s==='p')return all.filter(x=>x.tagName==='p');if(s.includes('[data-inbox-category="news"]'))return all.filter(x=>x.dataset.inboxCategory==='news');return []}
}
function row(type,a,b,game,key,date,result=''){return {event_key:key,event_type:type,challenger_name:a,opponent_name:b,game_name:game,occurred_at:date,result_detail:result}}
const duels=[
 row('completed','FO','RDG','Angler Dangler','a-completed','2026-12-04T21:18:37Z','FO defeated RDG 11,400 to 200 at Angler Dangler'),
 row('accepted','KAK','POD','Marble Madness','b-accepted','2026-12-04T01:59:40Z'),
 row('accepted','FO','RDG','Angler Dangler','a-accepted','2026-12-04T01:58:18Z'),
 row('issued','FO','RDG','Angler Dangler','a-issued','2026-12-04T01:57:20Z'),
 row('issued','KAK','POD','Marble Madness','b-issued','2026-12-04T01:56:44Z'),
 row('declined','AAA','BBB','Other Game','c-declined','2026-12-03T20:00:00Z'),
];
const flush=()=>new Promise(r=>setImmediate(r));
function fixture({snapshot=null,mine=false,medalFailure=false,medalCount=0}={}){
 const publicList=new El(),privateList=new El(),newsList=new El(),note=new El(),identity=new El(),empty=new El(),panel=new El(),inboxTab=new El(),scopes=['everyone','mine'].map(key=>{const e=new El();e.dataset.activityScope=key;return e}),filters=['all','news','social','medals','achievements','challenges'].map(key=>{const e=new El();e.dataset.inboxFilter=key;return e});
 privateList.querySelectorAll=()=>[];privateList.querySelector=()=>identity;identity.hidden=true;
 panel.querySelectorAll=q=>q==='[data-activity-scope]'?scopes:filters;panel.querySelector=()=>empty;
 const ids={'legends-hub-inbox-panel':panel,'legends-community-activity':publicList,'legends-inbox-items':privateList,'legends-inbox-news-list':newsList,'legends-activity-note':note,'legends-inbox-tab':inboxTab};
 const docs={getElementById:id=>ids[id]||null,createElement:t=>new El(t),createTextNode:v=>{const e=new El();e.textContent=v;return e}};
 const windowListeners={},window={__arcadeVerifiedPlayerPass:snapshot,addEventListener:(k,f)=>windowListeners[k]=f};
 const medals=Array.from({length:medalCount},(_,i)=>({player:'DON',game:'Game '+i,score:10,id:String(i+1),medal:'gold',date:'2026-12-04T23:00:00Z'}));
 const ctx={document:docs,window,localStorage:{getItem:()=>mine?'mine':null,setItem:()=>{}},MutationObserver:class{constructor(f){}observe(){}},setInterval(){},fetch:async url=>({ok:!(medalFailure&&url.includes('medals.json')),json:async()=>url.includes('medals.json')?{alerts:medals}:url.includes('arcade-records')?{records:[]}:url.includes('verified-challenge')?{schema_version:1,awards:[]}:[...duels,duels[0]]}),Intl,Date,Number};
 vm.runInNewContext(script,ctx);
 return {scope:i=>scopes[i].click(),filter:i=>filters[i].click(),activate:(player,source='verified_session_restore')=>windowListeners['arcade-player-pass-activated']({detail:{player,source}}),clear:()=>windowListeners['arcade-player-pass-verification-started'](),challenges:()=>publicList.children.filter(el=>el.dataset.activityKind==='challenges'&&el.querySelector('.legends-inbox-item-title')?.textContent!=='⚔️ THE DUEL ARENA IS QUIET').map(el=>el.textContent),titles:()=>publicList.children.map(el=>el.querySelector('.legends-inbox-item-title')?.textContent)}
}
test('FO and RDG each see issued, accepted, completed events, newest first, not other Duels',async()=>{
 const f=fixture({mine:true});await flush();assert.equal(f.challenges().length,0);
 for(const player of ['FO','RDG']){f.activate(player);const c=f.challenges();assert.equal(c.length,3);assert(c[0].includes('FO defeated RDG'));assert(c[1].includes('CHALLENGE ACCEPTED'));assert(c[2].includes('DUEL ALERT'));assert(c.every(x=>x.includes('Angler Dangler')));}
 f.filter(5);assert.equal(f.challenges().length,3);f.filter(3);assert.equal(f.challenges().length,0);
});
test('other pair see only their own challenge and acceptance; decline is included for both participants',async()=>{
 const f=fixture({mine:true});await flush();
 for(const player of ['KAK','POD']){f.activate(player);assert.equal(f.challenges().length,2);assert(f.challenges().every(x=>x.includes('Marble Madness')));}
 for(const player of ['AAA','BBB']){f.activate(player);assert.equal(f.challenges().length,1);assert(f.challenges()[0].includes('CHICKEN OUT'));}
 f.activate('DON');assert.equal(f.challenges().length,0);
});
test('everyone shows all unique Duel events regardless of identity, and activation is cleared correctly',async()=>{
 const f=fixture();await flush();assert.equal(f.challenges().length,6);
 f.activate('FO');assert.equal(f.challenges().length,6);f.scope(1);assert.equal(f.challenges().length,3);
 f.clear();assert.equal(f.challenges().length,0);f.activate('FO','cached');assert.equal(f.challenges().length,0);
 f.scope(0);assert.equal(f.challenges().length,6);
});
test('verified snapshot works on first render; own Duels are included beyond normal everyone cap',async()=>{
 const f=fixture({snapshot:{player:'RDG',source:'verified_session_restore'},medalCount:85});await flush();
 assert.equal(f.challenges().length,3);f.scope(1);assert.equal(f.challenges().length,3);
});
test('public medal feed failure does not hide Duel events',async()=>{
 const f=fixture({mine:true,medalFailure:true});await flush();f.activate('FO');assert.equal(f.challenges().length,3);
});
