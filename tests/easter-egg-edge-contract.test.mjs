/* Offline contract tests: no network, no Supabase writes, no deployment.
 * Run: node --experimental-strip-types tests/easter-egg-edge-contract.test.mjs
 */
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

const requests=[];
let handler;
let mode='valid';
let existing=false;
let roleHandle='ABC';
globalThis.Deno={
 env:{get:(name)=>({
  SUPABASE_URL:'https://test.supabase.invalid',
  SUPABASE_SERVICE_ROLE_KEY:'TEST_SERVICE_KEY',
  SUPABASE_ANON_KEY:'TEST_PUBLIC_KEY'
 })[name]},
 serve(fn){handler=fn}
};
globalThis.fetch=async (input,init={})=>{
 const url=String(input);requests.push({url,init});
 if(url.endsWith('/auth/v1/user'))
  return Response.json(mode==='invalid-token'?{message:'Invalid token'}:{id:'test-user'}, {status:mode==='invalid-token'?401:200});
 if(url.endsWith('/rest/v1/rpc/arcade_my_player_pass_role'))
  return Response.json(mode==='unmapped'?[]:[{iscored_handle:roleHandle,is_admin:false}]);
 if(url.includes('/rest/v1/arcade_easter_egg_claims')){
  if(init.method==='POST')return Response.json(existing?[]:[{claimed_at:'2026-12-01T00:00:00Z'}]);
  if(url.includes('player_initials=eq.'))return Response.json([{claimed_at:'2026-12-01T00:00:00Z'}]);
  return Response.json([{player_initials:'ABC',claimed_at:'2026-12-01T00:00:00Z'}]);
 }
 throw Error('Unexpected URL '+url);
};
await import(pathToFileURL(resolve('supabase/review-only/arcade-easter-egg-player-pass/index.ts')).href);
assert.equal(typeof handler,'function');
const call=async(method,token,body={})=>{
 requests.length=0;
 const req=new Request('https://test.supabase.invalid/functions/v1/arcade-easter-egg',{
  method,headers:{origin:'https://g1lgamesh20.github.io',...(token?{authorization:'Bearer '+token}:{})},
  ...(method==='POST'?{body:JSON.stringify(body)}:{})
 });
 const response=await handler(req);
 return {status:response.status,body:await response.json(),calls:[...requests]};
};
let result=await call('POST');
assert.equal(result.status,401);
assert.equal(result.calls.length,0);
mode='invalid-token';result=await call('POST','bad');
assert.equal(result.status,401);
assert.equal(result.calls.some(x=>x.url.includes('arcade_easter_egg_claims')),false);
mode='unmapped';result=await call('POST','valid');
assert.equal(result.status,403);
assert.equal(result.calls.some(x=>x.url.includes('arcade_easter_egg_claims')),false);
mode='valid';result=await call('POST','valid',{initials:'DON'});
assert.equal(result.status,200);
assert.equal(result.body.player,'ABC');
assert.equal(result.body.new_award,true);
const write=result.calls.find(x=>x.url.endsWith('/arcade_easter_egg_claims')&&x.init.method==='POST');
assert.deepEqual(JSON.parse(write.init.body),{player_initials:'ABC'});
existing=true;result=await call('POST','valid',{initials:'XYZ'});
assert.equal(result.status,200);
assert.equal(result.body.new_award,false);
result=await call('GET');
assert.equal(result.status,200);
assert.equal(result.body.claims[0].player_initials,'ABC');
// Origin checks must happen before any privileged calls.
requests.length=0;
const foreign=await handler(new Request('https://test.supabase.invalid/functions/v1/arcade-easter-egg',{
 method:'POST',headers:{origin:'https://evil.example',authorization:'Bearer valid'},body:'{}'
}));
assert.equal(foreign.status,403);
assert.equal(requests.length,0);
// Only the database-supported three-character handle format may be inserted.
roleHandle='ABCD';
result=await call('POST','valid');
assert.equal(result.status,403);
assert.equal(result.calls.some(x=>x.url.includes('arcade_easter_egg_claims')),false);
roleHandle='ABC';
// OPTIONS must not invoke any external dependency.
requests.length=0;
const preflight=await handler(new Request('https://test.supabase.invalid/functions/v1/arcade-easter-egg',{
 method:'OPTIONS',headers:{origin:'https://g1lgamesh20.github.io'}
}));
assert.equal(preflight.status,204);
assert.equal(requests.length,0);
assert.match(preflight.headers.get('access-control-allow-headers')||'',/authorization/);
// Prevent untrusted request bodies from affecting a real claim.
existing=false;
result=await call('POST','valid',{initials:'DON',player:'XYZ',is_admin:true});
assert.equal(result.body.player,'ABC');
assert.equal(result.calls.find(x=>x.init.method==='POST'&&x.url.endsWith('/arcade_easter_egg_claims')).init.body,'{"player_initials":"ABC"}');
console.log('PASS: 10 offline Easter Egg Edge Function contract cases');
