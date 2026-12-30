import { createClient } from "npm:@supabase/supabase-js@2.89.0";
const headers = {
 "Access-Control-Allow-Origin":"https://g1lgamesh20.github.io",
 "Access-Control-Allow-Headers":"apikey,content-type",
 "Access-Control-Allow-Methods":"GET,OPTIONS",
 "Content-Type":"application/json",
 "Cache-Control":"no-store, max-age=0",
 "Vary":"Origin",
};
const reply=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers});
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="GET")return reply(405,{state:"empty"});
 // This is a public, fixed closed-day feed (not a player-authenticated API).
 // Only the arcade's existing public project key is accepted, not a user ID.
 if(req.headers.get("apikey")!=="sb_publishable_AYOK3FB6Kw0Oun_Sugq1wQ_brAZ3VRi")return reply(401,{state:"empty"});
 const search=new URL(req.url).search;
 const week=search==="?range=week";
 if(search&&!week)return reply(400,{state:"empty"});
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!key)return reply(503,{state:"empty"});
 try{
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await db.rpc(week?"arcade_trivia_closed_week":"arcade_trivia_yesterday");
  if(error||!data)return reply(503,{state:"empty"});
  if(week){
   if(data.state!=="closed_week"||!Array.isArray(data.items)||data.items.length<1||data.items.length>7)return reply(200,{state:"empty"});
   // Only the fixed closed-week RPC supplies these records. No caller-selected dates.
   const items=data.items.map((item:Record<string,unknown>)=>({day:item.day,prompt:item.prompt,answer:item.answer,fact:item.fact}));
   return reply(200,{state:"closed_week",items,server_now:data.server_now,valid_until:data.valid_until});
  }
  if(data.state!=="yesterday")return reply(200,{state:"empty"});
  // Explicit allowlist; never transmit bank data or player information.
  return reply(200,{state:"yesterday",day:data.day,prompt:data.prompt,answer:data.answer,fact:data.fact,server_now:data.server_now,valid_until:data.valid_until});
 }catch{return reply(503,{state:"empty"});}
});
