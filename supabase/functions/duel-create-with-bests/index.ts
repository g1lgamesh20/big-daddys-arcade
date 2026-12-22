import {createClient} from "npm:@supabase/supabase-js@2";
import {playableIds} from "./tag-eligibility.mjs";
const headers={"Access-Control-Allow-Origin":"https://g1lgamesh20.github.io","Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(status:number,data:object)=>new Response(JSON.stringify(data),{status,headers});
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply(405,{ok:false});
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!key)return reply(503,{ok:false});
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");
 if(!token)return reply(401,{ok:false});
 const {data:{user},error}=await db.auth.getUser(token);
 if(error||!user)return reply(401,{ok:false});
 let b;try{b=await req.json()}catch{return reply(400,{ok:false})}
 const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
 if(!uuid.test(b?.p_opponent_id)||!uuid.test(b?.p_request_key)||!Number.isSafeInteger(b?.p_game_id)||b.p_game_id<=0||b.p_oath_accepted!==true)return reply(400,{ok:false});
 try{
   const tags=await fetch("https://g1lgamesh20.github.io/big-daddys-arcade/iscored-game-tags.json?t="+Date.now(),{cache:"no-store",signal:AbortSignal.timeout(12000)});
   if(!tags.ok)throw Error("tag feed unavailable");
   if(!playableIds(await tags.json()).has(String(b.p_game_id)))return reply(409,{ok:false,reason:"game-unavailable"});
 }catch{return reply(503,{ok:false,reason:"tag-feed-unavailable"});}
 let bests:Record<string,number>=Object.create(null),observed:string|null=null;
 try{
 const res=await fetch("https://www.iScored.info/api/G1LGAMESH/getAllScores",{headers:{Accept:"application/json"},signal:AbortSignal.timeout(12000)});
 if(!res.ok)throw Error("feed");const raw=await res.json();if(!Array.isArray(raw?.scores))throw Error("shape");
 for(const row of raw.scores){if(String(row.game)!==String(b.p_game_id))continue;
 const name=String(row.name||"").trim().toUpperCase(),score=Number(row.score);
 if(!name||row.score===null||row.score===""||typeof row.score==="boolean"||!Number.isSafeInteger(score)||score<0)throw Error("invalid score");
 bests[name]=Math.max(bests[name]??0,score);
 }
 observed=new Date().toISOString();
 }catch{bests=Object.create(null);observed=null;}
 const {data,error:rpcError}=await db.rpc("arcade_duel_create_with_bests",{p_auth_user:user.id,p_opponent_id:b.p_opponent_id,p_game_id:b.p_game_id,p_request_key:b.p_request_key,p_oath_accepted:true,p_observed_at:observed,p_bests:bests});
 return rpcError?reply(403,{ok:false}):reply(200,data);
});