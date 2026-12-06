import {createClient} from "npm:@supabase/supabase-js@2";
const origin="https://g1lgamesh20.github.io";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,apikey,content-type","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(status:number,data:object)=>new Response(JSON.stringify(data),{status,headers});
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
async function stableUuid(s:string){const b=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)));b[6]=(b[6]&15)|80;b[8]=(b[8]&63)|128;const h=[...b.slice(0,16)].map(x=>x.toString(16).padStart(2,"0")).join("");return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20,32)].join("-");}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST"||req.headers.get("origin")!==origin)return reply(403,{ok:false});
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");
 if(!url||!key||!token)return reply(401,{ok:false});
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error}=await db.auth.getUser(token);
 if(error||!user?.id)return reply(401,{ok:false});
 let input:{duel_id?:unknown,event_type?:unknown}={};try{input=await req.json()}catch{return reply(400,{ok:false})}
 if(typeof input.duel_id!=="string"||!uuid.test(input.duel_id)||!["issued","accepted","declined"].includes(String(input.event_type)))return reply(400,{ok:false});
 const {data:event,error:claimError}=await db.rpc("arcade_duel_claim_public_push",{p_duel_id:input.duel_id,p_event_type:input.event_type,p_auth_user_id:user.id});
 if(claimError)return reply(503,{ok:false,reason:"claim-error"});
 if(!event)return reply(200,{ok:true,queued:false});
 const app=Deno.env.get("ONESIGNAL_APP_ID"),apiKey=Deno.env.get("ONESIGNAL_REST_API_KEY");
 if(!app||!apiKey)return reply(503,{ok:false,reason:"push-not-configured"});
 const challenger=String(event.challenger_name).slice(0,30),opponent=String(event.opponent_name).slice(0,30),game=String(event.game_name).slice(0,100);
 const issued=event.event_type==="issued",accepted=event.event_type==="accepted";
 const heading=issued?"🚨 DUEL ALERT!":accepted?"⚔️ CHALLENGE ACCEPTED!":"🐔 CHICKEN OUT!";
 const content=issued?challenger+" challenged "+opponent+" to a Duel at "+game+"! Will they accept or CHICKEN OUT? 🐔":accepted?opponent+" accepted "+challenger+"'s "+game+" Duel! IT'S ON!":opponent+" chickened out of "+challenger+"'s "+game+" Duel!";
 const res=await fetch("https://api.onesignal.com/notifications",{method:"POST",headers:{"Authorization":"Key "+apiKey,"Content-Type":"application/json"},body:JSON.stringify({app_id:app,target_channel:"push",included_segments:["Subscribed Users"],headings:{en:heading},contents:{en:content},url:"https://g1lgamesh20.github.io/big-daddys-arcade/duel.html?result="+encodeURIComponent(input.duel_id),idempotency_key:await stableUuid(event.event_key)})});
 let data:{id?:string}={};try{data=await res.json()}catch{}
 if(!res.ok||!data.id)return reply(502,{ok:false,reason:"provider-rejected"});
 await db.from("arcade_duel_public_events").update({push_delivered_at:new Date().toISOString(),push_provider_id:data.id}).eq("event_key",event.event_key).is("push_delivered_at",null);
 return reply(200,{ok:true,push:"provider-accepted"});
});