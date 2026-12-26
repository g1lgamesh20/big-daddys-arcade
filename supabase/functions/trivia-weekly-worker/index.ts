// Independent weekly recap: only a one-use cron capability can claim a delivery.
import { createClient } from "npm:@supabase/supabase-js@2.89.0";
import { formatWeeklyRecap } from "./message.mjs";
const reply=(status:number,data:object)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
Deno.serve(async req=>{
 if(req.method!=="POST")return reply(405,{ok:false});
 const token=req.headers.get("x-trivia-weekly-token")||"";
 if(!/^[0-9a-f]{64}$/.test(token))return reply(401,{ok:false});
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 const app=Deno.env.get("ONESIGNAL_APP_ID"),pushKey=Deno.env.get("ONESIGNAL_REST_API_KEY");
 if(url!=="https://jrqzwlowxofnyqpmjgkg.supabase.co"||!key||!app||!pushKey||
    Deno.env.get("PERSONAL_PUSH_SEND_ENABLED")!=="true"||
    Deno.env.get("PERSONAL_PUSH_ALLOWED_PROJECT_REF")!=="jrqzwlowxofnyqpmjgkg"||
    Deno.env.get("PERSONAL_PUSH_PRODUCTION_SEND_APPROVED")!=="true")
   return reply(503,{ok:false,reason:"delivery-not-configured"});
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:claim,error}=await db.rpc("arcade_trivia_weekly_claim",{p_token:token});
 if(error)return reply(503,{ok:false,reason:"claim-unavailable"});
 if(!claim)return reply(200,{ok:true,sent:0});
 const message=formatWeeklyRecap(claim.recap);
 const ids=Array.isArray(claim.targets)?[...new Set(claim.targets)]:[];
 let providerId:string|null=null;
 if(message&&ids.length&&ids.every(id=>typeof id==="string"&&/^[a-zA-Z0-9-]{8,200}$/.test(id))&&
   typeof claim.id==="string"&&/^[0-9a-f-]{36}$/i.test(claim.id)){
   try {
     const res=await fetch("https://api.onesignal.com/notifications",{
       method:"POST",headers:{"Content-Type":"application/json",Authorization:"Key "+pushKey},
       body:JSON.stringify({app_id:app,target_channel:"push",include_subscription_ids:ids,
         headings:{en:message.title},contents:{en:message.body},
         url:"https://g1lgamesh20.github.io/big-daddys-arcade/#trivia-leaderboard",idempotency_key:claim.id}),
       signal:AbortSignal.timeout(12000)
     });
     const result=await res.json();
     if(res.ok&&typeof result.id==="string"&&result.id.length>0)providerId=result.id;
   }catch{ /* Same persisted key on bounded retries. */ }
 }
 const {data:finished,error:finishError}=await db.rpc("arcade_trivia_weekly_finish",{
   p_id:claim.id,p_attempt:claim.attempt,p_status:providerId?"sent":"pending",p_provider_id:providerId
 });
 if(finishError||finished!==true)return reply(503,{ok:false,reason:"delivery-record-not-confirmed"});
 return reply(providerId?200:502,{ok:!!providerId,sent:providerId?1:0});
});
