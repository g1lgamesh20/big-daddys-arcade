import assert from 'node:assert/strict';
let handler, claim, credential, calls, receipt, providerStatus, heartbeat;
const nonce='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'.repeat(2);
const fixed='https://api.github.com/repos/g1lgamesh20/big-daddys-arcade/actions/workflows/score-refresh-backstop.yml';
globalThis.Deno={serve:h=>handler=h,env:{get(k){return ({SUPABASE_URL:'https://local.invalid',SUPABASE_SERVICE_ROLE_KEY:'fake-service-key',ARCADE_WATCHDOG_GITHUB_TOKEN:credential})[k];}}};
globalThis.fetch=async(url,opts)=>{
 calls.push({url,method:opts.method||'GET'});
 if(url.endsWith('/arcade_watchdog_claim'))return Response.json(claim);
 if(url.endsWith('/arcade_watchdog_finish')){receipt=JSON.parse(opts.body);return Response.json(true);}
 if(url.startsWith('https://raw.githubusercontent.com/'))return Response.json(heartbeat);
 if(url===fixed)return Response.json({state:'active',path:'.github/workflows/score-refresh-backstop.yml'});
 if(url===fixed+'/dispatches'){assert.deepEqual(JSON.parse(opts.body),{ref:'main'});assert.equal(opts.headers.Authorization,'Bearer fake-token');return new Response(null,{status:providerStatus});}
 throw Error('Unexpected endpoint');
};
await import('../supabase/functions/arcade-watchdog-recovery/index.ts');
const when=minutes=>new Date(Date.now()-minutes*60000).toISOString();
function reset(mode='dispatch'){claim={mode,heartbeat_at:when(90)};credential='fake-token';calls=[];receipt=null;providerStatus=204;heartbeat={schema_version:1,last_success_at:when(70)};}
async function invoke(n=nonce){return handler(new Request('https://local.invalid',{method:'POST',body:JSON.stringify({nonce:n})}));}
const dispatches=()=>calls.filter(x=>x.url===fixed+'/dispatches').length;
reset();assert.equal((await invoke('wrong')).status,401);assert.equal(calls.length,0);
reset();claim=null;assert.equal((await invoke()).status,401);assert.equal(dispatches(),0);
reset('verify');credential=undefined;assert.equal((await invoke()).status,200);assert.equal(receipt.outcome,'credential_missing');assert.equal(dispatches(),0);
reset('verify');await invoke();assert.equal(receipt.outcome,'verified_read');assert.equal(dispatches(),0);
reset();heartbeat.last_success_at=when(10);await invoke();assert.equal(receipt.outcome,'skipped_fresh');assert.equal(dispatches(),0);
reset();heartbeat.last_success_at=when(100);await invoke();assert.equal(receipt.outcome,'invalid_heartbeat');assert.equal(dispatches(),0);
reset();heartbeat.last_success_at=when(-10);await invoke();assert.equal(receipt.outcome,'invalid_heartbeat');assert.equal(dispatches(),0);
reset();await invoke();assert.equal(receipt.outcome,'accepted');assert.equal(dispatches(),1);
reset();providerStatus=403;await invoke();assert.equal(receipt.outcome,'auth_error');assert.equal(dispatches(),1);
console.log('PASS: invalid/unauthorized request, missing credential, read-only verification, fresh/regressed/future heartbeat, dispatch acceptance, provider rejection');
