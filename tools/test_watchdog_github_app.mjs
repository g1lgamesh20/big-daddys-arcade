import assert from 'node:assert/strict';
import {generateKeyPairSync,verify} from 'node:crypto';
const keys=generateKeyPairSync('rsa',{modulusLength:2048});
const pem=keys.privateKey.export({type:'pkcs1',format:'pem'});
const nonce='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'.repeat(2);
const api='https://api.github.com',repo='g1lgamesh20/big-daddys-arcade',workflow=api+'/repos/'+repo+'/actions/workflows/score-refresh-backstop.yml';
let handler,env,calls,claim,receipt,installStatus,tokenPermissions,tokenRepos,dispatchStatus,heartbeat;
const when=m=>new Date(Date.now()-60000*m).toISOString();
function reset(mode='verify'){
 env={SUPABASE_URL:'https://local.invalid',SUPABASE_SERVICE_ROLE_KEY:'fake-service-key',ARCADE_WATCHDOG_GITHUB_APP_ID:'1234',ARCADE_WATCHDOG_GITHUB_APP_PRIVATE_KEY:pem,ARCADE_WATCHDOG_GITHUB_TOKEN:'fake-pat'};calls=[];claim={mode,heartbeat_at:when(90)};receipt=null;installStatus=200;tokenPermissions={actions:'write'};tokenRepos=[{full_name:repo}];dispatchStatus=204;heartbeat={schema_version:1,last_success_at:when(70)};
}
globalThis.Deno={serve:h=>handler=h,env:{get:k=>env[k]}};
globalThis.fetch=async(url,opts)=>{
 const auth=opts.headers?.Authorization;calls.push({url,auth,method:opts.method||'GET'});
 if(url.endsWith('/arcade_watchdog_claim'))return Response.json(claim);
 if(url.endsWith('/arcade_watchdog_finish')){receipt=JSON.parse(opts.body);return Response.json(true);}
 if(url===api+'/repos/'+repo+'/installation'){
  const jwt=auth.slice(7),[h,p,s]=jwt.split('.');assert.equal(JSON.parse(Buffer.from(h,'base64url')).alg,'RS256');const payload=JSON.parse(Buffer.from(p,'base64url'));assert.equal(payload.iss,'1234');assert.ok(payload.exp-payload.iat<=600);assert.ok(verify('RSA-SHA256',Buffer.from(h+'.'+p),keys.publicKey,Buffer.from(s,'base64url')));
  return Response.json({id:456,app_id:1234,permissions:{actions:'write'},suspended_at:null},{status:installStatus});
 }
 if(url===api+'/app/installations/456/access_tokens'){assert.deepEqual(JSON.parse(opts.body),{repositories:['big-daddys-arcade'],permissions:{actions:'write'}});return Response.json({token:'fake-app-token',expires_at:when(-60),permissions:tokenPermissions,repositories:tokenRepos},{status:201});}
 if(url===workflow)return Response.json({state:'active',path:'.github/workflows/score-refresh-backstop.yml'});
 if(url===workflow+'/dispatches'){assert.deepEqual(JSON.parse(opts.body),{ref:'main'});return new Response(null,{status:dispatchStatus});}
 if(url.startsWith('https://raw.githubusercontent.com/'))return Response.json(heartbeat);
 throw Error('unexpected URL');
};
await import('../supabase/functions/arcade-watchdog-recovery/index.ts');
async function run(){const res=await handler(new Request('https://local.invalid',{method:'POST',body:JSON.stringify({nonce})}));assert.equal(res.status,200);assert.equal(await res.text(),'{"ok":true}');}
function dispatches(){return calls.filter(c=>c.url===workflow+'/dispatches');}
reset();await run();assert.equal(receipt.outcome,'verified_app');assert.equal(calls.find(c=>c.url===workflow).auth,'Bearer fake-app-token');assert.equal(dispatches().length,0);
reset('dispatch');delete env.ARCADE_WATCHDOG_GITHUB_TOKEN;await run();assert.equal(receipt.outcome,'accepted_app');assert.equal(dispatches()[0].auth,'Bearer fake-app-token');
reset();installStatus=403;await run();assert.equal(receipt.outcome,'app_auth_error');assert.equal(calls.some(c=>c.url===workflow),false);
reset('dispatch');installStatus=403;await run();assert.equal(receipt.outcome,'accepted_pat_fallback');assert.equal(dispatches()[0].auth,'Bearer fake-pat');
reset('dispatch');dispatchStatus=403;await run();assert.equal(receipt.outcome,'auth_error');assert.equal(dispatches().length,1);
reset();delete env.ARCADE_WATCHDOG_GITHUB_APP_PRIVATE_KEY;await run();assert.equal(receipt.outcome,'app_config_incomplete');
reset();tokenPermissions={actions:'read'};await run();assert.equal(receipt.outcome,'app_auth_error');
reset();tokenRepos=[{full_name:'other/repo'}];await run();assert.equal(receipt.outcome,'app_auth_error');
reset('dispatch');heartbeat.last_success_at=when(10);await run();assert.equal(receipt.outcome,'skipped_fresh');assert.equal(dispatches().length,0);
console.log('PASS: RSA signature, repo-restricted minted token, App verification and dispatch, no-PAT operation, fallback, partial configuration, insufficient permission, incorrect repository, no second dispatch after rejection, fresh skip');
