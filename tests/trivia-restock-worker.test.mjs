import test from 'node:test';
import assert from 'node:assert/strict';
import {stripTypeScriptTypes} from 'node:module';
import fs from 'node:fs';
import vm from 'node:vm';
const source=stripTypeScriptTypes(fs.readFileSync(new URL('../supabase/functions/trivia-restock-worker/index.ts',import.meta.url),'utf8').replace(/^import .*$/m,''));
const id='ad47608b-6791-469f-98de-432b8d0c1c4b';
const fakeToken='a'.repeat(64);
function setup({claim={id,threshold:60,attempt:1,targets:['private-device-id']},providerOk=true,enabled=true,providerThrow=false,finishOk=true}={}){
 let handler;const calls=[],requests=[];
 const env={SUPABASE_URL:'https://jrqzwlowxofnyqpmjgkg.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'fake',ONESIGNAL_APP_ID:'fake-app',ONESIGNAL_REST_API_KEY:'fake-key',PERSONAL_PUSH_SEND_ENABLED:enabled?'true':'false',PERSONAL_PUSH_ALLOWED_PROJECT_REF:'jrqzwlowxofnyqpmjgkg',PERSONAL_PUSH_PRODUCTION_SEND_APPROVED:'true'};
 vm.runInNewContext(source,{Deno:{env:{get:n=>env[n]},serve:f=>handler=f},createClient:()=>({rpc:async(name,args)=>{calls.push({name,args});return {data:name.endsWith('claim')?claim:finishOk};}}),fetch:async(url,opts)=>{requests.push(JSON.parse(opts.body));if(providerThrow)throw Error('timeout');return Response.json(providerOk?{id:'provider-accepted'}:{errors:['failed']},{status:providerOk?200:503});},Response,AbortSignal,JSON});
 return {calls,requests,invoke:(token=fakeToken)=>handler(new Request('https://example.test',{method:'POST',headers:{'x-trivia-stock-token':token}}))};
}
test('invalid token and disabled worker never claim or send',async()=>{const a=setup();assert.equal((await a.invoke('wrong')).status,401);assert.equal(a.calls.length,0);const b=setup({enabled:false});assert.equal((await b.invoke()).status,503);assert.equal(b.calls.length,0);});
test('healthy bank / invalid or used capability does not send',async()=>{const s=setup({claim:null});assert.equal((await s.invoke()).status,200);assert.equal(s.requests.length,0);});
for(const threshold of [60,30,7,0])test('valid threshold '+threshold+' uses only the bound DON subscription and persisted idempotency key',async()=>{const s=setup({claim:{id,threshold,attempt:2,targets:['private-device-id','private-device-id']}});assert.equal((await s.invoke()).status,200);assert.deepEqual(s.requests[0].include_subscription_ids,['private-device-id']);assert.equal(s.requests[0].idempotency_key,id);assert.equal(s.requests[0].included_segments,undefined);assert.equal(s.calls[1].args.p_status,'sent');assert.equal(s.calls[1].args.p_attempt,2);});
test('timeout and provider rejection retry instead of claiming success',async()=>{for(const opts of [{providerOk:false},{providerThrow:true}]){const s=setup(opts);assert.equal((await s.invoke()).status,502);assert.equal(s.calls[1].args.p_status,'pending');assert.equal(s.requests[0].idempotency_key,id);}});
test('failure to persist acceptance is not reported as sent',async()=>{const s=setup({finishOk:false});assert.equal((await s.invoke()).status,503);});
test('malformed or empty targets cannot broadcast',async()=>{for(const targets of [[],['bad']]){const s=setup({claim:{id,threshold:60,attempt:1,targets}});assert.equal((await s.invoke()).status,502);assert.equal(s.requests.length,0);}});
