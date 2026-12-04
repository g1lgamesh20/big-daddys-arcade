import {createClient} from "npm:@supabase/supabase-js@2";
import {firstEligible,type ApprovedRow} from "./verification.ts";
import {cutoffState,sameEvidence} from "./cutoff.ts";
import {completedRoast} from "./roast.ts";
const origin="https://g1lgamesh20.github.io";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,apikey,content-type","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(status:number,data:object)=>new Response(JSON.stringify(data),{status,headers});
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST"||req.headers.get("origin")!==origin)return reply(403,{ok:false});
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),operator=Deno.env.get("PLAYER_PASS_OPERATOR_USER_ID");
 const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");
 if(!url||!key||!operator||!token)return reply(401,{ok:false});
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error}=await db.auth.getUser(token);
 if(error||!user||user.id!==operator||user.is_anonymous===true||!user.app_metadata?.providers?.includes("github"))return reply(403,{ok:false});
 const {data:admin,error:adminError}=await db.rpc("arcade_operator_is_active_admin",{p_auth_user_id:user.id});
 if(adminError||admin!==true)return reply(403,{ok:false});
 let input;try{input=await req.json()}catch{return reply(400,{ok:false})}
 const action=input?.action;
 if(action!=="list"&&action!=="confirm")return reply(400,{ok:false});
 if(action==="confirm"&&(typeof input.duel_id!=="string"||!uuid.test(input.duel_id)||input.confirm_queue!==true||!Object.hasOwn(input,"challenger")||!Object.hasOwn(input,"opponent")))return reply(400,{ok:false,reason:"queue-review-required"});
 const now=Date.now();
 let query=db.from("arcade_duels").select("id,status,challenger_name,game_id,game_name,created_at,score_deadline").in("status",["accepted","awaiting_scores"]).lte("score_deadline",new Date(now).toISOString()).order("score_deadline").limit(100);
 if(action==="confirm")query=query.eq("id",input.duel_id);
 const {data:duels,error:duelError}=await query;
 if(duelError)return reply(503,{ok:false,reason:"duel-query-failed"});
 if(!duels?.length)return action==="list"?reply(200,{ok:true,duels:[]}):reply(409,{ok:false,reason:"not-open-or-before-cutoff"});
 let rows:ApprovedRow[];
 try{
  const res=await fetch("https://www.iScored.info/api/G1LGAMESH/getAllScores",{headers:{Accept:"application/json"},signal:AbortSignal.timeout(12000)});
  if(!res.ok)throw Error("feed");const feed=await res.json();if(!Array.isArray(feed?.scores))throw Error("shape");rows=feed.scores;
 }catch{return reply(503,{ok:false,reason:"approved-feed-unavailable"})}
 const output:object[]=[];
 for(const duel of duels){
  try{
   const {data:identities,error:idError}=await db.rpc("arcade_duel_operator_evidence_identity",{p_duel_id:duel.id,p_operator_id:user.id});
   const i=identities?.[0];
   if(idError||identities?.length!==1||!i?.opponent_handle||i.status!==duel.status||String(i.game_id)!==String(duel.game_id)||i.challenger_name!==duel.challenger_name||Date.parse(i.created_at)!==Date.parse(duel.created_at)||Date.parse(i.score_deadline)!==Date.parse(duel.score_deadline))throw Error("identity");
   const a=firstEligible(rows,duel.challenger_name,duel.game_id,duel.created_at,duel.score_deadline),b=firstEligible(rows,i.opponent_handle,duel.game_id,duel.created_at,duel.score_deadline);
   const state=cutoffState(a,b,duel.score_deadline,now);
   if(state==="played"){
    if(action==="confirm")return reply(409,{ok:false,reason:"both-scores-now-available"});
    output.push({id:duel.id,challenger_name:duel.challenger_name,opponent_name:i.opponent_handle,game_name:duel.game_name,deadline:duel.score_deadline,challenger:a,opponent:b,status:"played-awaiting-worker"});continue;
   }
   if(state!=="cutoff-review-required")throw Error("not-due");
   const outcome=cutoffState(a,b,duel.score_deadline,now,true);
   const preview=await completedRoast({event_key:"duel-public:"+duel.id+":completed",event_type:"completed",duel_id:duel.id,challenger_name:duel.challenger_name,opponent_name:i.opponent_handle,game_name:duel.game_name,challenger_score:a?.score??null,opponent_score:b?.score??null,winner_name:a?duel.challenger_name:b?i.opponent_handle:null,resolution_type:outcome});
   if(action==="list"){output.push({id:duel.id,challenger_name:duel.challenger_name,opponent_name:i.opponent_handle,game_name:duel.game_name,deadline:duel.score_deadline,challenger:a,opponent:b,status:state,announcement:preview.body});continue;}
   if(!sameEvidence(a,input.challenger)||!sameEvidence(b,input.opponent))return reply(409,{ok:false,reason:"evidence-changed"});
   const {data:result,error:finalError}=await db.rpc("arcade_duel_finalize_no_show",{p_duel_id:duel.id,p_challenger_score:a?.score??null,p_opponent_score:b?.score??null,p_challenger_score_id:a?.id??null,p_opponent_score_id:b?.id??null,p_operator_id:user.id,p_queue_confirmed:true});
   if(finalError||result?.ok!==true)return reply(409,{ok:false,reason:result?.reason||"finalization-failed"});
   return reply(200,{ok:true,result,push:"queued-for-minute-worker"});
  }catch{
   if(action==="confirm")return reply(409,{ok:false,reason:"verification-failed"});
   output.push({id:duel.id,game_name:duel.game_name,status:"verification-failed"});
  }
 }
 return reply(200,{ok:true,duels:output});
});