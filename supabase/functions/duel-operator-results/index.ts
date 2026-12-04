import {completedRoast} from "./roast.ts";
import {verifyOperatorScores, type ApprovedRow} from "./verification.ts";
import {createClient} from "npm:@supabase/supabase-js@2";
const origin="https://g1lgamesh20.github.io";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,apikey,content-type","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(status:number,data:object)=>new Response(JSON.stringify(data),{status,headers});
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
async function stableUuid(s:string){const b=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)));b[6]=(b[6]&15)|80;b[8]=(b[8]&63)|128;const h=[...b.slice(0,16)].map(x=>x.toString(16).padStart(2,"0")).join("");return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20,32)].join("-");}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST"||req.headers.get("origin")!==origin)return reply(403,{ok:false});
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),operatorId=Deno.env.get("PLAYER_PASS_OPERATOR_USER_ID");
 const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");
 if(!url||!key||!operatorId||!token)return reply(401,{ok:false});
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error}=await db.auth.getUser(token);
 if(error||!user||user.id!==operatorId||user.is_anonymous===true||!user.app_metadata?.providers?.includes("github"))return reply(403,{ok:false});
 const {data:admin}=await db.rpc("arcade_operator_is_active_admin",{p_auth_user_id:user.id});
 if(admin!==true)return reply(403,{ok:false});
 let body:{duel_id?:unknown,challenger_score?:unknown,opponent_score?:unknown,confirm_verified?:unknown,preview?:unknown,dry_run?:unknown}={};
 try{body=await req.json()}catch{return reply(400,{ok:false})}
 if(typeof body.duel_id!=="string"||!uuid.test(body.duel_id))return reply(400,{ok:false});
 const {data:duel,error:duelError}=await db.from("arcade_duels").select("id,status,challenger_name,game_id,game_name,created_at,score_deadline,opponent_player_id").eq("id",body.duel_id).maybeSingle();
 if(duelError||!duel)return reply(404,{ok:false});
 // Preview exposes no fabricated winner and sends no push.
 if(body.preview===true)return reply(200,{ok:true,preview:true,status:duel.status,score_deadline:duel.score_deadline,eligible:duel.status==="accepted"&&Number.isFinite(Date.parse(duel.score_deadline))&&Date.now()>=Date.parse(duel.score_deadline)+9*60*60*1000});
 // Friday result window: existing Duel deadlines are Friday 00:00 Eastern.
 // Friday has no DST transition, so 9 elapsed hours is 09:00 Eastern.
 // This is a release-time safeguard, NOT iScored evidence verification.
 const releaseAt=Date.parse(duel.score_deadline)+9*60*60*1000;
 if(!Number.isFinite(releaseAt))return reply(409,{ok:false,reason:"invalid-score-deadline"});
 if(Date.now()<releaseAt)return reply(409,{ok:false,reason:"friday-nine-eastern-not-reached"});
 const a=body.challenger_score,b=body.opponent_score;
 if(body.confirm_verified!==true||!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||Number(a)<0||Number(b)<0)return reply(400,{ok:false,reason:"verified-scores-required"});
 // Fail closed: operator assertion alone is insufficient. Verify both original
 // on-time submissions against the currently approved iScored feed.
 // Canonical handle comes from the operator-only DB function, not an
 // optional public accepted-event row (production has no such rows).
 const {data:identities,error:identityError}=await db.rpc("arcade_duel_operator_evidence_identity",
   {p_duel_id:body.duel_id,p_operator_id:user.id});
 const identity=Array.isArray(identities)?identities[0]:null;
 if(identityError||identities?.length!==1||!identity?.opponent_handle||
    identity.status!=="accepted"||String(identity.game_id)!==String(duel.game_id)||
    identity.challenger_name!==duel.challenger_name||
    Date.parse(identity.created_at)!==Date.parse(duel.created_at)||
    Date.parse(identity.score_deadline)!==Date.parse(duel.score_deadline))
  return reply(409,{ok:false,reason:"duel-evidence-identity-unavailable"});
 let approvedRows:ApprovedRow[];
 try{
  const evidenceResponse=await fetch("https://www.iScored.info/api/G1LGAMESH/getAllScores",
    {headers:{"Accept":"application/json"},signal:AbortSignal.timeout(12000)});
  if(!evidenceResponse.ok)return reply(503,{ok:false,reason:"iscored-feed-unavailable"});
  const evidence=await evidenceResponse.json();
  if(!evidence||!Array.isArray(evidence.scores))return reply(503,{ok:false,reason:"iscored-feed-invalid"});
  approvedRows=evidence.scores;
 }catch{return reply(503,{ok:false,reason:"iscored-feed-unavailable"})}
 let verification;
 try{
  verification=verifyOperatorScores({
   challenger_name:duel.challenger_name,opponent_handle:identity.opponent_handle,
   game_id:duel.game_id,created_at:duel.created_at,score_deadline:duel.score_deadline
  },approvedRows,Number(a),Number(b));
 }catch{return reply(409,{ok:false,reason:"iscored-evidence-ambiguous"})}
 if(!verification.ok)return reply(409,{ok:false,reason:verification.reason});
 // Dry-run follows the same auth, timing, and approved-score checks, then
 // exits BEFORE any finalization RPC, event mutation, or OneSignal call.
 if(body.dry_run===true){
  const eventKey="duel-public:"+body.duel_id+":completed";
  const roast=await completedRoast({
   event_key:eventKey,event_type:"completed",duel_id:body.duel_id,
   challenger_name:duel.challenger_name,opponent_name:identity.opponent_handle,
   game_name:duel.game_name,challenger_score:Number(a),opponent_score:Number(b),
   winner_name:Number(a)>Number(b)?duel.challenger_name:Number(b)>Number(a)?identity.opponent_handle:null,
   push_claimed_at:null,push_delivered_at:null
  });
  return reply(200,{ok:true,dry_run:true,decision:"READY_FOR_OPERATOR_REVIEW",
   event_key:eventKey,score_ids:verification.scoreIds,
   announcement:{title:roast.title,body:roast.body,outcome:roast.outcome}});
 }
 const {data:result,error:finalError}=await db.rpc("arcade_duel_finalize_verified",{p_duel_id:body.duel_id,p_challenger_score:a,p_opponent_score:b,p_operator_id:user.id});
 if(finalError||result?.ok!==true)return reply(409,{ok:false,reason:result?.reason||"finalization-unavailable"});
 const eventKey="duel-public:"+body.duel_id+":completed";
 const {data:event}=await db.from("arcade_duel_public_events").select("event_key,event_type,duel_id,challenger_name,opponent_name,game_name,challenger_score,opponent_score,winner_name,push_delivered_at,push_claimed_at").eq("event_key",eventKey).maybeSingle();
 if(!event||event.push_delivered_at)return reply(200,{ok:true,finalized:true,push:event?.push_delivered_at?"already-announced":"unavailable"});
 // Use canonical persisted result scores and winner, never client-provided copy.
 let roast;
 try{roast=await completedRoast(event)}
 catch{return reply(409,{ok:true,finalized:true,push:"roast-preview-requires-review"})}
 const app=Deno.env.get("ONESIGNAL_APP_ID"),pushKey=Deno.env.get("ONESIGNAL_REST_API_KEY");
 if(!app||!pushKey)return reply(200,{ok:true,finalized:true,push:"not-configured"});
 // Atomic compare-and-set claim on the existing unique event key.
 // Only one concurrent worker may reach OneSignal. Never automatically
 // release a claim after a provider timeout: delivery status may be unknown.
 const claimedAt=new Date().toISOString();
 const {data:claim,error:claimError}=await db.from("arcade_duel_public_events")
  .update({push_claimed_at:claimedAt}).eq("event_key",eventKey)
  .is("push_claimed_at",null).is("push_delivered_at",null)
  .select("event_key").maybeSingle();
 if(claimError)return reply(503,{ok:true,finalized:true,push:"claim-unavailable"});
 if(!claim)return reply(200,{ok:true,finalized:true,push:"already-claimed"});
 let res:Response;
 try{res=await fetch("https://api.onesignal.com/notifications",{method:"POST",headers:{"Authorization":"Key "+pushKey,"Content-Type":"application/json"},body:JSON.stringify({app_id:app,target_channel:"push",included_segments:["Subscribed Users"],headings:{en:roast.title},contents:{en:roast.body.slice(0,220)},url:"https://g1lgamesh20.github.io/big-daddys-arcade/",idempotency_key:await stableUuid(eventKey)})});}
 catch{return reply(503,{ok:true,finalized:true,push:"delivery-unknown-claim-held"})}
 let response:{id?:string}={};try{response=await res.json()}catch{}
 if(!res.ok||!response.id)return reply(200,{ok:true,finalized:true,push:"provider-unavailable"});
 await db.from("arcade_duel_public_events").update({push_delivered_at:new Date().toISOString(),push_provider_id:response.id}).eq("event_key",eventKey).is("push_delivered_at",null);
 return reply(200,{ok:true,finalized:true,push:"provider-accepted"});
});