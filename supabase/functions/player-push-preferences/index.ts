// REVIEW ONLY. Do not deploy until approved staging authentication tests.
// Authenticated player can read or change only their own initialized toggles.
import {createClient} from "npm:@supabase/supabase-js@2";
const origin="https://g1lgamesh20.github.io";
const headers={"Access-Control-Allow-Origin":origin,
 "Access-Control-Allow-Methods":"POST, OPTIONS",
 "Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info",
 "Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin"};
const reply=(status:number,data:object)=>new Response(JSON.stringify(data),{status,headers});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply(405,{error:"Method not allowed"});
 if(req.headers.get("origin")!==origin)return reply(403,{error:"Origin denied"});
 if(!(req.headers.get("content-type")||"").startsWith("application/json"))
   return reply(415,{error:"JSON required"});
 const token=(req.headers.get("authorization")||"").match(/^Bearer\s+(\S+)$/i)?.[1];
 if(!token)return reply(401,{error:"Authentication required"});
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),
   service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!anon||!service)return reply(503,{error:"Unavailable"});
 const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:identity,error:authError}=await auth.auth.getUser(token);
 if(authError||!identity.user)return reply(401,{error:"Authentication required"});
 let body:Record<string,unknown>;
 try{
   const raw=await req.text();
   if(raw.length>512)return reply(413,{error:"Request too large"});
   const parsed=JSON.parse(raw);
   if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))throw Error();
   body=parsed;
 }catch{return reply(400,{error:"Invalid request"});}
 if(Object.keys(body).some(k=>!["action","kind","enabled"].includes(k)))
   return reply(400,{error:"Unexpected field"});
 if(body.action!=="get"&&body.action!=="set")
   return reply(400,{error:"Invalid action"});
 if(body.action==="get"&&(body.kind!==undefined||body.enabled!==undefined))
   return reply(400,{error:"Invalid read request"});
 if(body.action==="set"&&
   (!["medal_props","medal_trash_talk"].includes(String(body.kind))||
    typeof body.enabled!=="boolean"))
   return reply(400,{error:"Invalid toggle"});
 const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error}=await db.rpc("arcade_personal_push_manage_preference",{
   p_auth_user_id:identity.user.id,p_action:body.action,
   p_kind:body.action==="set"?body.kind:null,
   p_enabled:body.action==="set"?body.enabled:null
 });
 if(error){
   if(/Active Player Pass required/i.test(error.message))return reply(403,{error:"Active Player Pass required"});
   if(/Preferences not initialized/i.test(error.message))return reply(409,{error:"Preferences not initialized"});
   console.error("Preference update failed",error.code);
   return reply(503,{error:"Unable to manage preferences"});
 }
 return reply(200,data??{ok:false});
});
