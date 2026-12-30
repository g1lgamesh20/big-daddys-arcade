import assert from 'node:assert/strict';
let handler,allowed=true,roleAllowed=true,scoreFeedOK=true,scoreFetches=0,rpcCalls=0;
globalThis.Deno={serve:fn=>handler=fn,env:{get:k=>k==='SUPABASE_URL'?'https://fixture.invalid':'mock-anon'}};
const realFetch=globalThis.fetch;
let rows=[
 {id:'legacy-props:1',kind:'props',target:'score:456',actor:'SPC',recipient:null,date:'2026-12-29T12:00:00Z',reaction:'poop'},
 {id:'community:1',kind:'community',target:'community:1',actor:'DON',message:'Hello',date:'2026-12-29T12:01:00Z'},
 {id:'thread-comment:1',kind:'comment',target:'moment_photo:test:0',actor:'VJG',recipient:'DON',message:'Nice photo!'}
];
globalThis.fetch=async (url,opts)=>{
 if(url.includes('/arcade_hub_social_page')){
  rpcCalls++;assert.equal(opts.headers.Authorization,'Bearer token');assert.equal(JSON.parse(opts.body).p_offset,0);
  return allowed?Response.json({ok:true,items:structuredClone(rows),more:false}):new Response(null,{status:403});
 }
 if(url.includes('iScored.info')){scoreFetches++;return scoreFeedOK?Response.json({scores:[{id:456,name:'DON',gameName:'Gauntlet'}]}):new Response(null,{status:503});}
 if(url.includes('/arcade_my_player_pass_role'))return Response.json(roleAllowed?[{iscored_handle:'DON'}]:[]);
 throw Error('Unexpected fetch: '+url);
};
const req=(origin='https://g1lgamesh20.github.io',token=true)=>new Request('https://fixture.invalid',{method:'POST',headers:{origin,...(token?{authorization:'Bearer token'}:{})},body:'{"offset":0}'});
try{
 await import('../supabase/functions/arcade-hub-social-feed/index.ts');
 assert.equal((await handler(req('https://evil.invalid'))).status,403);
 assert.equal((await handler(req(undefined,false))).status,401);
 allowed=false;assert.equal((await handler(req())).status,403);assert.equal(scoreFetches,0);
 allowed=true;const first=await handler(req());assert.equal(first.status,200);
 const feed=await first.json();assert.equal(feed.items.length,3);assert.equal(feed.items[0].recipient,'DON');assert.equal(feed.items[0].game,'Gauntlet');assert.equal(feed.items[2].recipient,'DON');assert.equal(scoreFetches,1);
 assert.equal((await handler(req())).status,200);assert.equal(scoreFetches,1,'Metadata must be cached rather than hammering iScored');
 roleAllowed=false;assert.equal((await handler(req())).status,403,'Revoked session must not receive private rows');
 roleAllowed=true;rows=[{id:'missing',kind:'props',target:'score:999',actor:'SPC',reaction:'heart'}];const missing=await (await handler(req())).json();assert.equal(missing.items.length,1);assert(!missing.items[0].recipient,'Unknown scorer must not be invented');
 console.log('PASS: authenticated complete Hub social feed, approved score enrichment, caching, revocation and unresolved score preservation');
}finally{globalThis.fetch=realFetch;delete globalThis.Deno;}
