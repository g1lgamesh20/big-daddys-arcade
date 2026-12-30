import assert from 'node:assert/strict';
import test from 'node:test';
globalThis.window={addEventListener(){}};
const {remainingMs,rankTrivia,createTriviaAPI}=await import('../daily-retro-trivia.js');
const clock={deadline:'2026-12-22T12:00:25Z',server_now:'2026-12-22T12:00:00Z'};
test('server absolute deadline and network delay',()=>{
 assert.equal(remainingMs(clock,0,500),24500);
 assert.equal(remainingMs(clock,5000,1000),19000);
 assert.equal(remainingMs(clock,30000),0);
 assert.equal(remainingMs({},0),0);
 assert.equal(remainingMs({...clock,deadline:'2026-12-22T12:00:30Z'},0),25000);
});
test('competition ties, accuracy and no empty ranks',()=>{
 const rows=rankTrivia([{player:'B',correct:8,attempts:10,longest_streak:4},{player:'A',correct:8,attempts:12,longest_streak:3},{player:'C',correct:5,attempts:8,longest_streak:2},{player:'D',correct:0,attempts:0,longest_streak:0}]);
 assert.deepEqual(rows.map(r=>[r.player,r.rank,r.accuracy]),[['A',1,67],['B',1,80],['C',3,63]]);
});
test('RPC never accepts caller-supplied identity or elapsed time',async()=>{
 const sent=[];const api=createTriviaAPI({auth:{getSession:async()=>({data:{session:{access_token:'demo'}}})},functions:{invoke:async(name,params)=>{sent.push([name,params.body]);return {data:{state:'finished'}};}}});
 await api('answer',{day:'2026-12-22',choice:2,player:'DON',elapsed:0});
 assert.deepEqual(sent,[['daily-retro-trivia',{action:'answer',day:'2026-12-22',choice:2}]]);
});
test('no session means no function call',async()=>{
 const api=createTriviaAPI({auth:{getSession:async()=>({data:{session:null}})},functions:{invoke:async()=>{throw Error('Should not call');}}});
 assert.deepEqual(await api('start'),{state:'pass_required'});
});

// Minimal DOM harness for interaction-state regression checks in CI without a
// browser executable. Real mobile/PWA layout and focus still require testing.
class FakeElement extends EventTarget{
 constructor(tag){super();this.tagName=tag.toUpperCase();this.children=[];this._text='';this.className='';this.style={};this.disabled=false;this.open=false;this.hidden=false;this.attributes={};this.dataset={};this.classList={remove:(n)=>{this.className=this.className.split(' ').filter(x=>x!==n).join(' ');},add:(n)=>{if(!this.className.split(' ').includes(n))this.className+=' '+n;},toggle:(n,on)=>{this.className=this.className.split(' ').filter(x=>x!==n).join(' ');if(on)this.className+=' '+n;}};}
 set textContent(v){this._text=String(v);this.children=[];}
 get textContent(){return this._text+this.children.map(x=>x.textContent).join('');}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=[...nodes];this._text='';}
 setAttribute(k,v){this.attributes[k]=String(v);}
 querySelectorAll(sel){const match=x=>sel.startsWith('.')?x.className.split(' ').includes(sel.slice(1)):x.tagName.toLowerCase()===sel;return this.children.flatMap(c=>[...(match(c)?[c]:[]),...c.querySelectorAll(sel)]);}
 querySelector(sel){return this.querySelectorAll(sel)[0]||null;}
 focus(){globalThis.document.activeElement=this;}
 showModal(){this.open=true;}
 close(){this.open=false;this.dispatchEvent(new Event('close'));}
 click(){if(!this.disabled)this.dispatchEvent(new Event('click'));}
 get isConnected(){return true;}
 get lastChild(){return this.children.at(-1);}
}
const doc=new EventTarget();doc.createElement=tag=>new FakeElement(tag);doc.createTextNode=text=>{const n=new FakeElement('#text');n.textContent=text;return n;};doc.body=new FakeElement('body');doc.hidden=false;doc.activeElement=null;
globalThis.document=doc;
globalThis.window=new EventTarget();
const {createTriviaDialog,mountTriviaOperator,mountDailyRetroTrivia}=await import('../daily-retro-trivia.js');
const settle=()=>new Promise(resolve=>setTimeout(resolve,10));
test('official dialog: explicit start, stable deadline, failed answer reconciliation, tie ranks',async()=>{
 let state='ready',deadline,selected,starts=0,answers=0;
 const mock=async(action,body={})=>{
  if(action==='start'){starts++;if(state==='ready'){state='playing';deadline=Date.now()+25000;}}
  if(action==='answer'){answers++;selected=body.choice;state='finished';throw Error('Network failure after write');}
  if(action==='leaderboard')return {state:'leaderboard',players:[{player:'A',correct:3,attempts:4,longest_streak:2},{player:'B',correct:3,attempts:3,longest_streak:3}]};
  if(state==='ready')return {state};
  const q={state,day:'2026-12-22',prompt:'Synthetic',choices:['A','B','C','D']};
  if(state==='playing')return {...q,deadline:new Date(deadline).toISOString(),server_now:new Date().toISOString()};
  return {...q,selected,correct:selected===2,correct_choice:2,explanation:'Practice'};
 };
 const dialog=createTriviaDialog(mock);const root=doc.body.children.at(-1);
 dialog.open();await settle();assert.equal(starts,0);assert.match(root.textContent,/Ready to play/);
 root.querySelectorAll('button').find(x=>x.textContent.includes('START')).click();await settle();
 assert.equal(starts,1);assert.equal(root.querySelectorAll('.trivia-choice').length,4);
 dialog.close();dialog.open();await settle();assert.equal(starts,1);assert.equal(root.querySelectorAll('.trivia-choice').length,4);
 const choice=root.querySelectorAll('.trivia-choice')[1];choice.click();choice.click();await settle();
 assert.equal(answers,1);assert.match(root.textContent,/Connection interrupted/);
 root.querySelectorAll('button').find(x=>x.textContent==='CHECK STATUS').click();await settle();
 assert.match(root.textContent,/CORRECT!/);assert.equal(root.querySelectorAll('.correct-choice').length,1);assert.match(root.textContent,/Correct answer: B/);assert.match(root.textContent,/Your recorded answer: B/);assert.match(root.textContent,/Check back tomorrow/);
 root.querySelectorAll('button').find(x=>x.textContent==='TRIVIA LEADERBOARD').click();await settle();
 assert.deepEqual(root.querySelectorAll('tr').slice(1).map(x=>x.children[0].textContent),['1','1']);
 assert.equal(answers,1);dialog.close();
});
test('operator practice and stock use only stock endpoint',async()=>{
 const calls=[];const host=new FakeElement('section');
 const supabase={auth:{getSession:async()=>({data:{session:{access_token:'demo'}}})},functions:{invoke:async(_,p)=>{calls.push(p.body.action);return {data:{state:'stock',enabled:false,total:365,unused:60,low_stock:true}};}}};
 mountTriviaOperator({host,supabase});await settle();assert.match(host.textContent,/REFILL NEEDED/);
 host.querySelectorAll('button').find(x=>x.textContent==='PRACTICE PREVIEW').click();await settle();
 const root=doc.body.children.at(-1);assert.match(root.textContent,/PRACTICE PREVIEW/);
 root.querySelectorAll('button').find(x=>x.textContent.includes('START')).click();await settle();
 root.querySelectorAll('.trivia-choice')[1].click();await settle();
 assert.match(root.textContent,/CORRECT!/);assert.deepEqual(calls,['stock']);root.close();
});
test('timeout reconciles status without submitting an answer',async()=>{
 let calls=[],deadline;const api=async action=>{
  calls.push(action);
  if(action==='start')deadline=Date.now()+250;
  if(!deadline)return {state:'ready'};
  const q={day:'2026-12-22',prompt:'Synthetic',choices:['A','B','C','D']};
  return Date.now()>=deadline?{...q,state:'finished',selected:null,correct:false,correct_choice:2,explanation:'Mock'}:{...q,state:'playing',deadline:new Date(deadline).toISOString(),server_now:new Date().toISOString()};
 };
 const dialog=createTriviaDialog(api),root=doc.body.children.at(-1);
 dialog.open();await settle();root.querySelectorAll('button').find(x=>x.textContent.includes('START')).click();
 await new Promise(resolve=>setTimeout(resolve,750));
 assert.match(root.textContent,/TIME’S UP!/);assert.deepEqual(calls,['status','start','status']);dialog.close();
});
test('disabled production stays hidden; signout clears an open modal',async()=>{
 const launch=new FakeElement('button');launch.append(new FakeElement('small'));launch.hidden=true;doc.getElementById=id=>id==='daily-retro-trivia-open'?launch:null;
 let state='disabled',callback;let session={access_token:'mock',user:{id:'player1'}};
 const supabase={auth:{getSession:async()=>({data:{session}}),onAuthStateChange:fn=>{callback=fn;fn('INITIAL_SESSION',session);}},functions:{invoke:async()=>({data:{state}})}};
 mountDailyRetroTrivia({supabase});await settle();assert.equal(launch.hidden,true);
 state='ready';window.dispatchEvent(new Event('arcade-player-pass-activated'));await settle();assert.equal(launch.hidden,false);
 launch.click();await settle();const root=doc.body.children.at(-1);assert.equal(root.open,true);
 session=null;callback('SIGNED_OUT',null);await settle();assert.equal(root.open,false);assert.equal(launch.hidden,true);assert.equal(root.querySelectorAll('.trivia-choice').length,0);
});

test('completed menu remains purple destination, reopens actual result on status, never starts again',async()=>{
 const launch=new FakeElement('button');launch.append(new FakeElement('small'));launch.hidden=true;doc.getElementById=id=>id==='daily-retro-trivia-open'?launch:null;
 let state='ready',calls=[],session={access_token:'mock',user:{id:'player2'}};
 const response=()=>state==='finished'?{state,day:'2026-12-22',prompt:'Review question',choices:['A','B','C','D'],selected:1,correct:false,correct_choice:2,explanation:'Review fact'}:{state};
 const supabase={auth:{getSession:async()=>({data:{session}}),onAuthStateChange:fn=>fn('INITIAL_SESSION',session)},functions:{invoke:async(_,p)=>{calls.push(p.body.action);return {data:response()};}}};
 mountDailyRetroTrivia({supabase});await settle();assert.equal(launch.hidden,false);
 state='finished';launch.click();await settle();const root=doc.body.children.at(-1);
 assert.match(root.textContent,/Review question/);assert.match(root.textContent,/Review fact/);assert.match(root.textContent,/Your recorded answer: A/);
 assert.equal(launch.hidden,false);assert.match(launch.title,/Review today’s result/);root.close();await settle();
 assert.equal(launch.hidden,false);
 window.dispatchEvent(new Event('arcade-player-pass-verification-started'));await settle();assert.equal(launch.hidden,false);
 launch.click();await settle();assert.match(root.textContent,/Review fact/);assert(root.querySelectorAll('.trivia-choice').every(x=>x.disabled));assert(calls.every(x=>x==='status'));root.close();await settle();
 state='ready';window.dispatchEvent(new Event('pageshow'));await settle();assert.match(launch.title,/Play today’s trivia question/);
});

test('Players leaderboard opens standings directly without starting a quiz and respects Player Pass',async()=>{
 const launch=new FakeElement('button'),leaders=new FakeElement('button');launch.hidden=leaders.hidden=true;
 launch.append(new FakeElement('small'));launch.lastChild.textContent='DAILY TRIVIA QUESTIONS';
 doc.getElementById=id=>id==='daily-retro-trivia-open'?launch:id==='trivia-leaderboard-open'?leaders:null;
 let session={access_token:'mock',user:{id:'player3'}},callback,calls=[];
 const supabase={auth:{getSession:async()=>({data:{session}}),onAuthStateChange:fn=>{callback=fn;fn('INITIAL_SESSION',session);}},functions:{invoke:async(_,p)=>{calls.push(p.body.action);return {data:p.body.action==='leaderboard'?{state:'leaderboard',players:[{player:'DON',correct:4,attempts:5,longest_streak:3}]}:{state:'ready'}};}}};
 mountDailyRetroTrivia({supabase});await settle();assert.equal(launch.hidden,false);assert.equal(leaders.hidden,false);assert.match(launch.textContent,/DAILY TRIVIA QUESTIONS/);
 calls=[];leaders.click();await settle();const root=doc.body.children.at(-1);assert.match(root.textContent,/TRIVIA LEADERBOARD/);assert.match(root.textContent,/DON/);assert.deepEqual(calls,['leaderboard']);assert.equal(root.querySelectorAll('.trivia-choice').length,0);
 session=null;callback('SIGNED_OUT',null);await settle();assert.equal(root.open,false);assert.equal(launch.hidden,true);assert.equal(leaders.hidden,true);
});

test('weekly recap displays ties, perfect participation and streak without changing lifetime standings',async()=>{
 const data={state:'leaderboard',players:[{player:'AAA',correct:14,attempts:20,longest_streak:10}],weekly_recap:{week_start:'2026-12-22',week_end:'2026-12-28',players:[{player:'AAA',rank:1,correct:7,participation:7,active_streak:10},{player:'BBB',rank:1,correct:7,participation:7,active_streak:7},{player:'CCC',rank:3,correct:4,participation:7,active_streak:0}]}};
 const modal=createTriviaDialog(async()=>data),root=doc.body.children.at(-1);modal.open('leaderboard');await settle();
 assert.match(root.textContent,/WEEKLY RECAP/);assert.match(root.textContent,/Perfect Week: AAA, BBB/);assert.match(root.textContent,/Perfect Attendance: AAA, BBB, CCC/);assert.match(root.textContent,/LIFETIME STANDINGS/);
 assert.equal(root.querySelectorAll('table').length,2);assert.match(root.textContent,/14/);modal.close();
});
test('weekly notification deep link opens leaderboard after verified status, not a quiz',async()=>{
 globalThis.window=new EventTarget();window.location={hash:'#trivia-leaderboard',pathname:'/big-daddys-arcade/',search:''};
 window.history={replaceState:()=>{window.location.hash='';}};
 const launch=new FakeElement('button'),leaders=new FakeElement('button');doc.getElementById=id=>id==='daily-retro-trivia-open'?launch:id==='trivia-leaderboard-open'?leaders:null;
 let session=null,callback,calls=[];
 const supabase={auth:{getSession:async()=>({data:{session}}),onAuthStateChange:fn=>{callback=fn;fn('INITIAL_SESSION',session);}},functions:{invoke:async(_,p)=>{calls.push(p.body.action);return {data:p.body.action==='leaderboard'?{state:'leaderboard',players:[]}:{state:'ready'}};}}};
 mountDailyRetroTrivia({supabase});await settle();const root=doc.body.children.at(-1);assert.equal(root.open,false);assert.equal(calls.length,0);
 session={access_token:'mock',user:{id:'pass'}};callback('SIGNED_IN',session);await settle();
 assert.equal(root.open,true);assert(calls.includes('leaderboard'));assert(!calls.includes('start'));assert.equal(window.location.hash,'');root.close();
});

test('attract weekly reader uses only existing verified leaderboard action and ignores late signout response',async()=>{
 globalThis.window=new EventTarget();window.location={hash:'',pathname:'/big-daddys-arcade/',search:''};
 const launch=new FakeElement('button'),leaders=new FakeElement('button');doc.getElementById=id=>id==='daily-retro-trivia-open'?launch:id==='trivia-leaderboard-open'?leaders:null;
 let session={access_token:'mock',user:{id:'verified'}},callback,calls=[],release=null;
 const recap={week_start:'2026-12-22',week_end:'2026-12-28',players:[{player:'DON',rank:1,correct:7,participation:7,active_streak:7}]};
 const supabase={auth:{getSession:async()=>({data:{session}}),onAuthStateChange:fn=>{callback=fn;fn('INITIAL_SESSION',session);}},functions:{invoke:async(_,p)=>{calls.push(p.body.action);if(p.body.action==='leaderboard')return new Promise(resolve=>{release=()=>resolve({data:{state:'leaderboard',weekly_recap:recap}});});return {data:{state:'ready'}};}}};
 mountDailyRetroTrivia({supabase});await settle();assert.equal(await window.arcadeReadAttractWeekly(),null);assert(!calls.includes('leaderboard'));
 window.__arcadeVerifiedPlayerPass={player:'DON'};
 const read=window.arcadeReadAttractWeekly();await settle();assert.equal(typeof release,'function');release();assert.deepEqual(await read,recap);
 const late=window.arcadeReadAttractWeekly();await settle();session=null;window.__arcadeVerifiedPlayerPass=null;callback('SIGNED_OUT',null);release();assert.equal(await late,null);
 assert(!calls.includes('start')&&!calls.includes('answer'));
});
