// Independent DON-only operator alert. The cron job issues a short-lived,
// single-use capability; the database rechecks current stock and verified DON identity.
import { createClient } from "npm:@supabase/supabase-js@2";
const reply=(status:number,data:object)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
const copy:Record<number,{title:string,body:string}>={
 60:{title:"🧠 TRIVIA RESTOCK REMINDER",body:"60 or fewer unused questions remain. Time to plan a refill! Robot menu → Trivia & Birthday Previews."},
 30:{title:"⚠️ TRIVIA SUPPLY RUNNING LOW",body:"30 or fewer unused questions remain. Refill the bank soon to avoid interruption."},
 7:{title:"🚨 URGENT TRIVIA RESTOCK NEEDED",body:"7 or fewer unused questions remain. Please refill the bank this week."},
 0:{title:"🛑 TRIVIA QUESTION BANK EXHAUSTED",body:"No unused questions remain. Please refill the bank to keep Daily Retro Trivia going."}
};
Deno.serve(async req=>{
 if(req.method!=="POST")return reply(405,{ok:false});
 const token=req.headers.get("x-trivia-stock-token")||"";
 if(!/^[0-9a-f]{64}$/.test(token))return reply(401,{ok:false});
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 const app=Deno.env.get("ONESIGNAL_APP_ID"),pushKey=Deno.env.get("ONESIGNAL_REST_API_KEY");
 // Do not permit provider calls in any other environment or when personal
 // push delivery has been disabled by the existing operator controls.
 if(url!=="https://jrqzwlowxofnyqpmjgkg.supabase.co"||!key||!app||!pushKey||
    Deno.env.get("PERSONAL_PUSH_SEND_ENABLED")!=="true"||
    Deno.env.get("PERSONAL_PUSH_ALLOWED_PROJECT_REF")!=="jrqzwlowxofnyqpmjgkg"||
    Deno.env.get("PERSONAL_PUSH_PRODUCTION_SEND_APPROVED")!=="true")
   return reply(503,{ok:false,reason:"delivery-not-configured"});
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:claim,error}=await db.rpc("arcade_trivia_restock_claim",{p_token:token});
 if(error)return reply(503,{ok:false,reason:"claim-unavailable"});
 if(!claim)return reply(200,{ok:true,sent:0});
 const message=copy[claim.threshold];
 const ids=Array.isArray(claim.targets)?[...new Set(claim.targets)]:[];
 let providerId:string|null=null;
 if(message&&ids.length&&ids.every(id=>typeof id==="string"&&/^[a-zA-Z0-9-]{8,200}$/.test(id))&&
    typeof claim.id==="string"&&/^[0-9a-f-]{36}$/i.test(claim.id)){
   try{
    const res=await fetch("https://api.onesignal.com/notifications",{
     method:"POST",headers:{"Content-Type":"application/json",Authorization:"Key "+pushKey},
     body:JSON.stringify({app_id:app,target_channel:"push",include_subscription_ids:ids,
       headings:{en:message.title},contents:{en:message.body},
       url:"https://g1lgamesh20.github.io/big-daddys-arcade/",idempotency_key:claim.id}),
     signal:AbortSignal.timeout(12000)
    });
    const result=await res.json();
    if(res.ok&&typeof result.id==="string"&&result.id.length>0)providerId=result.id;
   }catch{ /* Retry with the same persisted idempotency key within the bounded window. */ }
 }
 const {data:finished,error:finishError}=await db.rpc("arcade_trivia_restock_finish",{
   p_id:claim.id,p_attempt:claim.attempt,p_status:providerId?"sent":"pending",p_provider_id:providerId
 });
 if(finishError||finished!==true)return reply(503,{ok:false,reason:"delivery-record-not-confirmed"});
 return reply(providerId?200:502,{ok:!!providerId,sent:providerId?1:0});
});
