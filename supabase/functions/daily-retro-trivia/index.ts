import { createClient } from "npm:@supabase/supabase-js@2.89.0";
const headers = {"Access-Control-Allow-Origin":"https://g1lgamesh20.github.io","Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers});
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply(405,{state:"invalid"});
 const url=Deno.env.get("SUPABASE_URL"), key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!key)return reply(503,{state:"unavailable"});
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
 if(!token)return reply(401,{state:"pass_required"});
 const {data:{user},error}=await db.auth.getUser(token);
 if(error||!user)return reply(401,{state:"pass_required"});
 let b;try{b=await req.json();}catch{return reply(400,{state:"invalid"});}
 if(!["status","start","answer","stock","leaderboard"].includes(b?.action))return reply(400,{state:"invalid"});
 if(b.action==="answer"&&(!/^\d{4}-\d{2}-\d{2}$/.test(b.day)||!Number.isInteger(b.choice)||b.choice<1||b.choice>4))return reply(400,{state:"invalid"});
 const {data,error:rpcError}=await db.rpc("arcade_trivia_action",{p_auth_user:user.id,p_action:b.action,p_day:b.action==="answer"?b.day:null,p_choice:b.action==="answer"?b.choice:null,p_github_verified:user.is_anonymous===false && Array.isArray(user.app_metadata?.providers) && user.app_metadata.providers.includes("github")});
 if(rpcError)return reply(503,{state:"unavailable"});
 if(b.action==="leaderboard"&&data?.state==="leaderboard"){
   const {data:weekly,error:weeklyError}=await db.rpc("arcade_trivia_latest_weekly_recap");
   if(!weeklyError&&weekly)data.weekly_recap=weekly;
 }
 return reply(data?.state==="forbidden"?403:200,data);
});
