import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
globalThis.crypto??=webcrypto;
const importFile=async path=>import('data:text/javascript,'+encodeURIComponent(readFileSync(new URL(path,import.meta.url),'utf8')));
const {matchesSubscriptionProof,tokenDigest}=await importFile('../supabase/functions/player-push-bind/proof.js');
const {startAutomaticPlayerPushBinding}=await importFile('../player-push-auto-bind.js');
const app='application',user='11111111-1111-1111-1111-111111111111',sub='22222222-2222-2222-2222-222222222222';
const token='synthetic-high-entropy-device-token-0123456789';
const payload={identity:{onesignal_id:user},subscriptions:[{id:sub,app_id:app,enabled:true,type:'ChromePush',token}]};
test('provider proof requires exact account, subscription, app, opted-in web type and token',async()=>{
 const digest=await tokenDigest(token);
 assert.equal(await matchesSubscriptionProof(payload,app,user,sub,digest),true);
 for(const modified of [{...payload,identity:{onesignal_id:sub}},...['enabled','app_id','id','type','token'].map(k=>({...payload,subscriptions:[{...payload.subscriptions[0],[k]:false}]}))]){
  assert.equal(await matchesSubscriptionProof(modified,app,user,sub,digest),false);
 }
 assert.equal(await matchesSubscriptionProof(payload,app,user,sub,'0'.repeat(64)),false);
 assert.equal(await matchesSubscriptionProof(payload,app,user,sub,null),false);
});
test('client sends only hashed proof, preserves opt-out and serializes duplicate refresh',async()=>{
 globalThis.window=new EventTarget();globalThis.document=new EventTarget();
 const requests=[];globalThis.fetch=async(url,opts)=>{requests.push(JSON.parse(opts.body));return {ok:true}};
 const push={id:sub,token,optedIn:true};
 const auth={getSession:async()=>({data:{session:{access_token:'synthetic-session',user:{id:'verified-player'}}}})};
 const binder=startAutomaticPlayerPushBinding({supabase:{auth,supabaseKey:'synthetic-key'},oneSignal:{User:{onesignalId:user,PushSubscription:push}},endpoint:'https://example.test',enabled:true});
 try{
  await Promise.all([binder.refresh(),binder.refresh()]);
  assert.equal(requests.length,1);
  assert.deepEqual(requests[0],{action:'bind',subscription_id:sub,onesignal_id:user,token_digest:await tokenDigest(token)});
  assert.ok(!JSON.stringify(requests).includes(token));
  push.optedIn=false;await binder.refresh();
  assert.ok(requests.some(r=>r.action==='unbind'));
 }finally{binder.destroy();}
});
test('missing token never binds',async()=>{
 globalThis.window=new EventTarget();globalThis.document=new EventTarget();
 globalThis.fetch=async()=>{throw Error('must not call network')};
 const binder=startAutomaticPlayerPushBinding({supabase:{auth:{getSession:async()=>({data:{session:{access_token:'a',user:{id:'p'}}}})}},oneSignal:{User:{onesignalId:user,PushSubscription:{id:sub,optedIn:true,token:null}}},endpoint:'https://example.test',enabled:true});
 try{assert.equal(await binder.refresh(),false);}finally{binder.destroy();}
});
