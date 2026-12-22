// Credentials stay in Edge Function secrets. Never include them in responses or logs.
import {createPrivateKey,sign} from "node:crypto";
import {Buffer} from "node:buffer";
const APP_ID_NAME="ARCADE_WATCHDOG_GITHUB_APP_ID";
const APP_KEY_NAME="ARCADE_WATCHDOG_GITHUB_APP_PRIVATE_KEY";
const API="https://api.github.com";
const REPO="g1lgamesh20/big-daddys-arcade";
class AppAuthError extends Error {
 httpStatus:number|null;
 constructor(httpStatus:number|null=null){super("App authorization failed");this.httpStatus=httpStatus;}
}
function ghHeaders(token:string) {
 return {Authorization:"Bearer "+token,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2026-03-10","User-Agent":"BigDaddysArcadeWatchdog/1.0"};
}
async function appToken(id:string,pem:string):Promise<string>{
 // GitHub uses RS256 with a short-lived app JWT. Node crypto accepts both PKCS#1 and PKCS#8 PEM.
 if(!/^\d{1,20}$/.test(id)||pem.length>20000)throw new AppAuthError();
 const now=Math.floor(Date.now()/1000);
 const encode=(p:unknown)=>Buffer.from(JSON.stringify(p)).toString("base64url");
 const unsigned=encode({alg:"RS256",typ:"JWT"})+"."+encode({iat:now-60,exp:now+480,iss:id});
 let jwt:string;
 try{jwt=unsigned+"."+sign("RSA-SHA256",Buffer.from(unsigned),createPrivateKey(pem.replace(/\\n/g,"\n"))).toString("base64url");}catch{throw new AppAuthError();}
 const headers=ghHeaders(jwt);
 const installed=await fetch(API+"/repos/"+REPO+"/installation",{headers,redirect:"error",signal:AbortSignal.timeout(6000)});
 if(installed.status!==200)throw new AppAuthError(installed.status);
 const installation=await installed.json();
 if(!Number.isSafeInteger(installation?.id)||installation.id<=0||String(installation.app_id)!==id||installation.suspended_at||installation.permissions?.actions!=="write")throw new AppAuthError(installed.status);
 const r=await fetch(API+"/app/installations/"+installation.id+"/access_tokens",{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify({repositories:["big-daddys-arcade"],permissions:{actions:"write"}}),redirect:"error",signal:AbortSignal.timeout(6000)});
 if(r.status!==201)throw new AppAuthError(r.status);
 const data=await r.json();
 if(typeof data?.token!=="string"||!data.token||data.permissions?.actions!=="write"||!Number.isFinite(Date.parse(data.expires_at))||Date.parse(data.expires_at)<=Date.now()+60000)throw new AppAuthError(r.status);
 if(Array.isArray(data.repositories)&&(data.repositories.length!==1||data.repositories[0]?.full_name!==REPO))throw new AppAuthError(r.status);
 return data.token;
}

const TOKEN_NAME = "ARCADE_WATCHDOG_GITHUB_TOKEN";
const WORKFLOW = "https://api.github.com/repos/g1lgamesh20/big-daddys-arcade/actions/workflows/score-refresh-backstop.yml";
const HEARTBEAT = "https://raw.githubusercontent.com/g1lgamesh20/big-daddys-arcade/main/refresh-health.json";
const json = (status: number) => new Response(JSON.stringify({ok:status===200}),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
async function rpc(name:string, data:Record<string,unknown>) {
 const url=Deno.env.get("SUPABASE_URL"), key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!key) throw new Error("Backend unavailable");
 const r=await fetch(url+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify(data),redirect:"error",signal:AbortSignal.timeout(5000)});
 if(!r.ok)throw new Error("RPC rejected");
 return await r.json();
}
function parseHeartbeat(payload:unknown, now:number, previous:unknown):number|null {
 if(!payload||typeof payload!=="object")return null;
 const p=payload as {schema_version?:unknown,last_success_at?:unknown};
 if(p.schema_version!==1||typeof p.last_success_at!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.test(p.last_success_at))return null;
 const stamp=Date.parse(p.last_success_at),old=typeof previous==="string"?Date.parse(previous):NaN;
 if(!Number.isFinite(stamp)||stamp>now+300000||(Number.isFinite(old)&&stamp<old))return null;
 return stamp;
}
Deno.serve(async(req:Request)=>{
 if(req.method!=="POST")return json(405);
 let nonce:string;
 try{
  // Bound request size even if Content-Length is absent.
  const body=await req.text();if(body.length>256)return json(400);
  const p=JSON.parse(body);
  if(typeof p?.nonce!=="string"||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}){2}$/.test(p.nonce))return json(401);
  nonce=p.nonce;
 }catch{return json(400);}
 let claim;
 try{claim=await rpc("arcade_watchdog_claim",{request_nonce:nonce});}catch{return json(503);}
 if(!claim||!["verify","dispatch"].includes(claim.mode))return json(401);
 const finish=async(outcome:string,http_status:number|null=null)=>{
  try{const done=await rpc("arcade_watchdog_finish",{request_nonce:nonce,outcome,http_status});return json(done===true?200:503);}catch{return json(503);}
 };
 // A partially configured or failing App cannot silently pass a verification via PAT.
 const pat=Deno.env.get(TOKEN_NAME)?.trim(),appId=Deno.env.get(APP_ID_NAME)?.trim(),appKey=Deno.env.get(APP_KEY_NAME)?.trim();
 let token=pat,source="pat";
 if(appId||appKey){
  if(!appId||!appKey){
   if(claim.mode==="verify"||!pat)return await finish("app_config_incomplete");
   source="pat_fallback";
  }else{
   try{token=await appToken(appId,appKey);source="app";}
   catch(err){
    if(claim.mode==="verify"||!pat)return await finish("app_auth_error",err instanceof AppAuthError?err.httpStatus:null);
    source="pat_fallback";
   }
  }
 }
 if(!token)return await finish("credential_missing");
 const headers=ghHeaders(token);
 try{
  if(claim.mode==="verify"){
   const r=await fetch(WORKFLOW,{headers,redirect:"error",signal:AbortSignal.timeout(9000)});
   if(r.status===401||r.status===403||r.status===404)return await finish("auth_error",r.status);
   if(r.status!==200)return await finish("api_error",r.status);
   const w=await r.json();
   return await finish(w?.state==="active"&&w?.path===".github/workflows/score-refresh-backstop.yml"?(source==="app"?"verified_app":"verified_read"):"api_error",r.status);
  }
  const probe=await fetch(HEARTBEAT+"?watchdog="+Date.now(),{headers:{"Cache-Control":"no-cache","User-Agent":"BigDaddysArcadeWatchdog/1.0"},redirect:"error",signal:AbortSignal.timeout(6000)});
  if(!probe.ok)return await finish("invalid_heartbeat",probe.status);
  let p:unknown;
  try{p=await probe.json();}catch{return await finish("invalid_heartbeat",probe.status);}
  const now=Date.now(),stamp=parseHeartbeat(p,now,claim.heartbeat_at);
  if(stamp===null)return await finish("invalid_heartbeat",probe.status);
  if(now-stamp<=45*60000)return await finish("skipped_fresh",probe.status);
  // Dispatch only the existing backstop; it rechecks staleness/pending primary runs.
  const r=await fetch(WORKFLOW+"/dispatches",{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify({ref:"main"}),redirect:"error",signal:AbortSignal.timeout(9000)});
  if(r.status===200||r.status===204)return await finish(source==="app"?"accepted_app":source==="pat_fallback"?"accepted_pat_fallback":"accepted",r.status);
  return await finish([401,403,404].includes(r.status)?"auth_error":"api_error",r.status);
 }catch{return await finish("network_error");}
});
