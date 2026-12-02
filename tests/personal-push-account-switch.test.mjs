import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const source=readFileSync(new URL("../player-push-auto-bind.js",import.meta.url),"utf8");
const {startAutomaticPlayerPushBinding}=await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"));

async function scenario(failFirstUnbind){
  let session={user:{id:"DON"},access_token:"token-DON"};
  const calls=[];
  let fail=failFirstUnbind;
  globalThis.window={addEventListener(){},removeEventListener(){}};
  globalThis.fetch=async (_url,options)=>{
    const body=JSON.parse(options.body);
    calls.push({action:body.action,token:options.headers.Authorization,subscription:body.subscription_id});
    if(body.action==="unbind"&&fail){fail=false;return {ok:false,status:503};}
    return {ok:true,status:200};
  };
  const supabase={supabaseKey:"test-public-key",auth:{getSession:async()=>({data:{session},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}};
  const push={optedIn:true,id:"sub-device-12345",addEventListener(){},removeEventListener(){}};
  const binder=startAutomaticPlayerPushBinding({supabase,oneSignal:{User:{PushSubscription:push}},endpoint:"https://staging.example",enabled:true});
  // Allow automatic initial refresh to finish.
  await new Promise(resolve=>setImmediate(resolve));
  session={user:{id:"POD"},access_token:"token-POD"};
  const first=await binder.refresh();
  const second=failFirstUnbind?await binder.refresh():null;
  binder.destroy();
  return {calls,first,second};
}

test("switching accounts unbinds with previous owner's token before binding next owner",async()=>{
  const {calls,first}=await scenario(false);
  assert.equal(first,true);
  assert.deepEqual(calls.map(c=>[c.action,c.token]),[
    ["bind","Bearer token-DON"],["unbind","Bearer token-DON"],["bind","Bearer token-POD"]
  ]);
});

test("failed unbind blocks new account binding until old owner revocation succeeds",async()=>{
  const {calls,first,second}=await scenario(true);
  assert.equal(first,false);
  assert.equal(second,true);
  assert.deepEqual(calls.map(c=>[c.action,c.token]),[
    ["bind","Bearer token-DON"],["unbind","Bearer token-DON"],
    ["unbind","Bearer token-DON"],["bind","Bearer token-POD"]
  ]);
});

test("overlapping refreshes serialize old-owner binding before account switch",async()=>{
  let session={user:{id:"DON"},access_token:"token-DON"};
  const calls=[];
  let releaseFirst;
  const firstRequest=new Promise(resolve=>{releaseFirst=resolve;});
  globalThis.window={addEventListener(){},removeEventListener(){}};
  globalThis.fetch=async (_url,options)=>{
    const action=JSON.parse(options.body).action;
    calls.push([action,options.headers.Authorization]);
    if(calls.length===1)await firstRequest;
    return {ok:true,status:200};
  };
  const supabase={supabaseKey:"test-public-key",auth:{getSession:async()=>({data:{session},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}};
  const push={optedIn:true,id:"sub-device-12345",addEventListener(){},removeEventListener(){}};
  const binder=startAutomaticPlayerPushBinding({supabase,oneSignal:{User:{PushSubscription:push}},endpoint:"https://staging.example",enabled:true});
  await new Promise(resolve=>setImmediate(resolve));
  session={user:{id:"POD"},access_token:"token-POD"};
  const next=binder.refresh();
  releaseFirst();
  assert.equal(await next,true);
  assert.deepEqual(calls,[
    ["bind","Bearer token-DON"],["unbind","Bearer token-DON"],["bind","Bearer token-POD"]
  ]);
  binder.destroy();
});
