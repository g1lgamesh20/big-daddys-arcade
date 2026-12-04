const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{stripTypeScriptTypes}=require('node:module');
const root=path.join(__dirname,'..'),dir=path.join(root,'supabase/functions/player-inbox-reactions');
const policy=require(path.join(dir,'policy.ts'));
const approved=[{id:'101',name:'DON'},{id:'102',name:'FO'},{id:'103',name:'DON'},{id:'103',name:'FO'}];
const rows=[
 {score_id:101,player_initials:'RDG',reaction:'heart',created_at:'2026-12-03T21:00:00Z',updated_at:'2026-12-04T21:00:00Z',device_token_hash:'private'},
 {score_id:102,player_initials:'ABC',reaction:'poop',created_at:'2026-12-04T22:00:00Z',device_token_hash:'private'},
 {score_id:101,player_initials:'FO',reaction:'trophy',created_at:'2026-12-04T20:00:00Z'}
];
const edgeSource=stripTypeScriptTypes(fs.readFileSync(path.join(dir,'index.ts'),'utf8').replace(/^import .*;\s*$/gm,''));
function endpoint({user=true,role='DON',revoked=false,feedError=false}={}){
 let handler,queries=0,roleChecks=0;
 const caller={auth:{getUser:async()=>({data:{user:user?{id:'uuid'}:null},error:user?null:'invalid'})},rpc:async()=>({data:role&&(!revoked||++roleChecks===1)?[{iscored_handle:role}]:[]})};
 const admin={from(table){assert.equal(table,'arcade_reactions');return {select(fields){assert(!fields.includes('device_token'));return {in(key,ids){queries++;assert.equal(key,'score_id');assert.deepEqual(Array.from(ids),[101]);return {order(){return {limit:async()=>({data:rows})}}}}}}}}};
 vm.runInNewContext(edgeSource,{...policy,Request,Response,AbortSignal,Deno:{env:{get:k=>k},serve:fn=>handler=fn},fetch:async()=>({ok:!feedError,json:async()=>({scores:approved})}),createClient:(_url,key)=>key==='SUPABASE_ANON_KEY'?caller:admin});
 return {request:(body={score_ids:['101','102','103']},token=true)=>handler(new Request('https://example.test/',{method:'POST',headers:{origin:'https://g1lgamesh20.github.io',...(token?{authorization:'Bearer mocked'}:{})},body:JSON.stringify(body)})),queries:()=>queries};
}
test('ownership requires actual approved score recipient, duplicate conflicting IDs are denied',()=>{
 assert.deepEqual(policy.ownApprovedScoreIds(approved,'DON',['101','102','103','999']),['101']);
 assert.deepEqual(policy.ownApprovedScoreIds(approved,'FO',['101','102','103']),['102']);
 assert.equal(policy.requestedScoreIds(['1','not a score']),null);
 assert.equal(policy.requestedScoreIds(Array(41).fill('1')),null);
 assert.deepEqual(policy.requestedScoreIds(['101','101']),['101']);
});
test('authorized response returns only active own-score sender, type and timestamp, no private token hash',async()=>{
 const e=endpoint(),response=await e.request();assert.equal(response.status,200);const data=await response.json();
 assert.deepEqual(data.score_ids,['101']);assert.equal(data.reactions.length,2);
 assert.deepEqual(data.reactions[0],{score_id:'101',reaction:'heart',sender_initials:'RDG',occurred_at:'2026-12-04T21:00:00Z'});
 assert.equal(data.reactions[1].reaction,'trophy');assert(!JSON.stringify(data).includes('private'));assert.equal(e.queries(),1);
});
test('missing auth, unregistered guest, invalid token, revoked or unavailable approved feed fail closed',async()=>{
 assert.equal((await endpoint().request(undefined,false)).status,401);
 assert.equal((await endpoint({user:false}).request()).status,401);
 const g=endpoint({role:null});assert.equal((await g.request()).status,403);assert.equal(g.queries(),0);
 assert.equal((await endpoint({revoked:true}).request()).status,403);
 assert.equal((await endpoint({feedError:true}).request()).status,503);
 assert.equal((await endpoint().request({score_ids:['bad']})).status,400);
});
const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),src=html.slice(html.indexOf('function inboxReactionLabel'),html.indexOf('async function loadPersonalAwards'));
function mockCard(kind,title,detail){return {kind,title,detail,dataset:{},children:[],append(n){this.children.push(n)}}}
function ui({privateRows=[{score_id:'101',reaction:'heart',sender_initials:'RDG',occurred_at:'2026-12-04T21:00:00Z'}],reject=false}={}){
 const rendered=[],socialList={replaceChildren(...cards){rendered.splice(0,Infinity,...cards)},append(c){rendered.push(c)}};
 const context={socialList,awardsRequest:1,verifiedInboxPlayer:'DON',ARCADE_SOCIAL:{anon:'public'},window:{arcadeFetchInboxReactions:async ids=>{assert.deepEqual(Array.from(ids),['101']);if(reject)throw Error('unavailable');return {ok:true,reactions:privateRows}}},fetch:async()=>({ok:true,json:async()=>({reactions:{heart:1},comments:[{player_initials:'FO',message:'nice',created_at:'2026-12-03T21:00:00Z'}]})}),inboxCard:mockCard,document:{createElement:()=>({textContent:''})},refreshInboxSelection(){}};
 vm.runInNewContext(src,context);return {context,rendered,load:()=>context.loadInboxSocial('DON',[],[{player:'DON',id:'101',game:'Nibbler'}],1)};
}
test('UI uses exact named reaction and timestamp, not a duplicate aggregate',async()=>{
 const u=ui();await u.load();assert.equal(u.rendered.length,2);
 assert.equal(u.rendered[0].title,'🪙 GIVE PROPS • ❤️ LOVE IT');
 assert.equal(u.rendered[0].detail,'Nibbler • FROM RDG');
 assert.equal(u.rendered[0].dataset.activityDate,'2026-12-04T21:00:00Z');
 assert.match(u.rendered[1].title,/TRASH TALK/);
});
test('successful empty private response never invents reaction; failure retains accurate type count without sender',async()=>{
 const empty=ui({privateRows:[]});await empty.load();assert.equal(empty.rendered.length,1);
 const unavailable=ui({reject:true});await unavailable.load();assert.equal(unavailable.rendered.length,2);
 assert(unavailable.rendered.some(c=>c.title.includes('❤️ LOVE IT ×1')&&c.detail.includes('Sender details temporarily unavailable')));
});
test('verification changes while fetching clear the request; all supported choices use their actual labels',async()=>{
 const u=ui();const p=u.load();u.context.awardsRequest=2;await p;assert.equal(u.rendered.length,0);
 for(const r of policy.REACTIONS)assert(u.context.inboxReactionLabel(r));assert.equal(u.context.inboxReactionLabel('fake'),null);
});
