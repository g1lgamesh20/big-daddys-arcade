import { createClient } from "npm:@supabase/supabase-js@2";
const URL=Deno.env.get("SUPABASE_URL")||"";
const KEY=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const origin="https://g1lgamesh20.github.io";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,apikey,content-type","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const respond=(status:number,body:object)=>new Response(JSON.stringify(body),{status,headers});
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
async function stableUuid(s:string){const b=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)));b[6]=(b[6]&15)|80;b[8]=(b[8]&63)|128;const h=[...b.slice(0,16)].map(x=>x.toString(16).padStart(2,"0")).join("");return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20,32)].join("-");}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST"||req.headers.get("origin")!==origin)return respond(403,{ok:false});
 const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");
 if(!token||!URL||!KEY)return respond(401,{ok:false});
 const db=createClient(URL,KEY,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error:authError}=await db.auth.getUser(token);
 if(authError||!user?.id)return respond(401,{ok:false});
 let body:{duel_id?:unknown}={};try{body=await req.json()}catch{return respond(400,{ok:false})}
 if(typeof body.duel_id!=="string"||!uuid.test(body.duel_id))return respond(400,{ok:false});
 const {data:event,error:claimError}=await db.rpc("arcade_duel_claim_push",{p_duel_id:body.duel_id,p_auth_user_id:user.id});
 if(claimError)return respond(503,{ok:false,reason:"claim-error"});
 if(!event)return respond(200,{ok:true,queued:false});
 const app=Deno.env.get("ONESIGNAL_APP_ID"),key=Deno.env.get("ONESIGNAL_REST_API_KEY");
 if(!app||!key)return respond(503,{ok:false,reason:"push-not-configured"});
 const {data:rows,error:targetError}=await db.rpc("arcade_personal_push_targets",{p_player_id:event.recipient_player_id});
 if(targetError)return respond(503,{ok:false,reason:"target-error"});
 const ids=[...new Set((rows||[]).map((x:{subscription_id:string})=>x.subscription_id))].filter((x):x is string=>typeof x==="string"&&/^[a-zA-Z0-9-]{8,200}$/.test(x));
 if(!ids.length)return respond(200,{ok:true,queued:true,push:"no-linked-subscription"});
 const scoreDay=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",weekday:"short",month:"short",day:"numeric"}).format(new Date(Date.parse(event.score_deadline)-1));
 const acceptBy=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",weekday:"short",hour:"numeric",minute:"2-digit",timeZoneName:"short"}).format(new Date(event.response_deadline));
 const result=await fetch("https://api.onesignal.com/notifications",{method:"POST",headers:{"Authorization":"Key "+key,"Content-Type":"application/json"},body:JSON.stringify({app_id:app,target_channel:"push",include_subscription_ids:ids,headings:{en:"⚔️ CHALLENGE YOUR RIVAL!!!"},contents:{en:String(event.challenger_name).slice(0,24)+" challenges you to "+String(event.game_name).slice(0,55)+"! Accept by "+acceptBy+". After accepting, submit by midnight "+scoreDay+" ET."},url:"https://g1lgamesh20.github.io/big-daddys-arcade/duel.html?challenge="+encodeURIComponent(body.duel_id),idempotency_key:await stableUuid(event.event_key)})});
 let response:{id?:string}={};try{response=await result.json()}catch{}
 if(!result.ok||!response.id)return respond(502,{ok:false,reason:"provider-rejected"});
 const receipt=await db.rpc("arcade_duel_finish_push",{p_event_key:event.event_key,p_provider_id:response.id});
 if(receipt.error||receipt.data!==true){console.error("Duel invitation receipt not recorded",receipt.error?.code??"not-claimed");return respond(503,{ok:false,reason:"provider-accepted-record-uncertain"});}
 return respond(200,{ok:true,push:"provider-accepted"});
});