// Use the existing restricted GitHub App installation, not a browser credential or a broad PAT.
import {createPrivateKey,sign} from "node:crypto";
import {Buffer} from "node:buffer";
import {createHandler,PUBLISH,MANAGE} from "./core.mjs";
const API="https://api.github.com";
const REPO="g1lgamesh20/big-daddys-arcade";
const BASE=API+"/repos/"+REPO;
const ghHeaders=(token:string)=>({Authorization:"Bearer "+token,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2026-03-10","User-Agent":"BigDaddysArcadeNews/1.0"});
const safeFetch=(url:string,init:RequestInit={})=>fetch(url,{...init,redirect:"error",signal:AbortSignal.timeout(10000)});
let cached:{token:string,expires:number}|null=null;
async function appToken():Promise<string>{
 if(cached&&cached.expires>Date.now()+60000)return cached.token;
 const id=Deno.env.get("ARCADE_WATCHDOG_GITHUB_APP_ID")?.trim()??"",pem=Deno.env.get("ARCADE_WATCHDOG_GITHUB_APP_PRIVATE_KEY")?.trim()??"";
 if(!/^\d{1,20}$/.test(id)||!pem||pem.length>20000)throw Error("App not configured");
 const now=Math.floor(Date.now()/1000),encode=(p:unknown)=>Buffer.from(JSON.stringify(p)).toString("base64url");
 const unsigned=encode({alg:"RS256",typ:"JWT"})+"."+encode({iat:now-60,exp:now+480,iss:id});
 const jwt=unsigned+"."+sign("RSA-SHA256",Buffer.from(unsigned),createPrivateKey(pem.replace(/\\n/g,"\n"))).toString("base64url");
 const headers=ghHeaders(jwt);
 const installationResponse=await safeFetch(BASE+"/installation",{headers});
 if(!installationResponse.ok)throw Error("App unavailable");
 const installation=await installationResponse.json();
 if(!Number.isSafeInteger(installation.id)||installation.id<=0||String(installation.app_id)!==id||installation.suspended_at||installation.permissions?.actions!=="write")throw Error("Invalid installation");
 const r=await safeFetch(API+"/app/installations/"+installation.id+"/access_tokens",{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify({repositories:["big-daddys-arcade"],permissions:{actions:"write"}})});
 if(r.status!==201)throw Error("Token unavailable");
 const data=await r.json(),expires=Date.parse(data.expires_at);
 if(typeof data.token!=="string"||!data.token||data.permissions?.actions!=="write"||!Number.isFinite(expires)||expires<=Date.now()+60000)throw Error("Invalid token");
 if(Array.isArray(data.repositories)&&(data.repositories.length!==1||data.repositories[0]?.full_name!==REPO))throw Error("Invalid repository scope");
 cached={token:data.token,expires};return data.token;
}
async function authenticate(token:string){
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!key)throw Error("Auth unavailable");
 // Both requests use the CALLER'S JWT, never service-role authorization.
 const headers={apikey:key,Authorization:"Bearer "+token,"Content-Type":"application/json"};
 const u=await safeFetch(url+"/auth/v1/user",{headers});
 if(u.status===401||u.status===403)return null;
 if(!u.ok)throw Error("Auth unavailable");
 const user=await u.json();
 if(user.is_anonymous!==false||!user.app_metadata?.providers?.includes("github"))return null;
 const r=await safeFetch(url+"/rest/v1/rpc/arcade_my_player_pass_role",{method:"POST",headers,body:"{}"});
 if(!r.ok)throw Error("Role unavailable");
 const rows=await r.json();return {user,role:Array.isArray(rows)?rows[0]:rows};
}
async function list(){
 // The main-branch archive is authoritative; GitHub Pages can lag a new commit.
 const r=await safeFetch("https://raw.githubusercontent.com/"+REPO+"/main/arcade-news.json?operator="+Date.now(),{headers:{"Cache-Control":"no-cache","User-Agent":"BigDaddysArcadeNews/1.0"}});
 if(!r.ok)throw Error("Archive unavailable");
 const data=await r.json();
 if(!Array.isArray(data.bulletins)||data.bulletins.length>100||data.bulletins.some((b:any)=>typeof b?.id!=="string"||typeof b.title!=="string"||typeof b.message!=="string"))throw Error("Invalid archive");
 return data.bulletins;
}
async function dispatch({workflow,body}:{workflow:string,body:unknown}){
 const token=await appToken();
 const r=await safeFetch(BASE+"/actions/workflows/"+workflow+"/dispatches",{method:"POST",headers:{...ghHeaders(token),"Content-Type":"application/json"},body:JSON.stringify(body)});
 if(r.status===204)return {run_id:null};
 if(r.status!==200)throw Error("Dispatch not confirmed");
 const result=await r.json();
 return {run_id:Number.isSafeInteger(result.workflow_run_id)?result.workflow_run_id:null};
}
async function status(runId:number){
 const r=await safeFetch(BASE+"/actions/runs/"+runId,{headers:ghHeaders(await appToken())});
 if(!r.ok)throw Error("Run unavailable");
 const run=await r.json();
 if(run.event!=="workflow_dispatch"||![PUBLISH,MANAGE].some(w=>run.path?.split("@")[0]===".github/workflows/"+w))throw Error("Unknown workflow");
 return {status:run.status,conclusion:run.conclusion,bulletins:run.status==="completed"?await list():null};
}
Deno.serve(createHandler({authenticate,list,dispatch,status}));
