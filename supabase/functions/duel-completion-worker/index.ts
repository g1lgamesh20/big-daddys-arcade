import { createClient } from "npm:@supabase/supabase-js@2";
import { firstEligible, submittedMillis, type ApprovedRow } from "./verification.ts";
import { completedRoast, type CompletedEvent } from "./roast.ts";
import { cutoffState } from "./cutoff.ts";
import { progressCopy } from "./progress.ts";
import { countdownCopy } from "./countdown.ts";
const reply=(status:number,data:object)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
async function stableUuid(s:string){
 const b=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)));
 b[6]=(b[6]&15)|80;b[8]=(b[8]&63)|128;
 const h=[...b.slice(0,16)].map(x=>x.toString(16).padStart(2,"0")).join("");
 return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20,32)].join("-");
}
Deno.serve(async req=>{
 if(req.method!=="POST")return reply(405,{ok:false});
 const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");
 if(!/^[0-9]{10}:[0-9a-f]{32}:[01]:[0-9a-f]{64}$/.test(token))return reply(401,{ok:false});
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),operator=Deno.env.get("PLAYER_PASS_OPERATOR_USER_ID");
 if(!url||!key||!operator)return reply(503,{ok:false,reason:"worker-not-configured"});
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:authorized,error:authError}=await db.rpc("arcade_duel_worker_authorize",{p_token:token});
 if(authError||authorized!==true)return reply(403,{ok:false});
 const {data:admin,error:adminError}=await db.rpc("arcade_operator_is_active_admin",{p_auth_user_id:operator});
 if(adminError||admin!==true)return reply(403,{ok:false,reason:"operator-configuration-inactive"});
 let body;try{body=await req.json()}catch{return reply(400,{ok:false})}
 if(typeof body?.dry_run!=="boolean"||body.dry_run!==(token.split(":")[2]==="1"))return reply(400,{ok:false});
 const dry=body.dry_run;
 const app=Deno.env.get("ONESIGNAL_APP_ID")||"6aca5b1a-5845-489a-a739-4d979d7f7cb4",pushKey=Deno.env.get("ONESIGNAL_REST_API_KEY");
 const {data:duels,error:duelError}=await db.from("arcade_duels").select("id,status,challenger_name,game_id,game_name,created_at,score_deadline").in("status",["accepted","awaiting_scores"]).order("created_at").limit(100);
 if(duelError)return reply(503,{ok:false,reason:"duel-query-failed"});
 const results:object[]=[];
 let failed=false;
 // Independent private response reminders; no score data, no broadcasts.
 if(!dry&&pushKey){
  const {data:claims,error:countdownError}=await db.rpc("arcade_duel_claim_countdown");
  if(countdownError){failed=true;results.push({countdown:"claim-failed"});}
  for(const claim of claims||[]){
   let status="failed",providerId:string|null=null;
   try{
    const {data:targets,error:targetError}=await db.rpc("arcade_personal_push_targets",{p_player_id:claim.recipient});
    if(targetError)throw Error("targets");
    const ids=[...new Set((targets||[]).map((r:{subscription_id:string})=>r.subscription_id))];
    if(ids.some(id=>typeof id!=="string"||!/^[a-zA-Z0-9-]{8,200}$/.test(id)))throw Error("invalid-target");
    const {data:due,error:dueError}=await db.rpc("arcade_duel_countdown_still_due",{p_duel:claim.duel_id,p_stage:claim.stage});
    if(dueError)throw Error("recheck");
    if(!due||!ids.length)status="suppressed";
    else{
     const {data:dates,error:datesError}=await db.from("arcade_duels").select("score_deadline").eq("id",claim.duel_id).single();
     if(datesError||!dates?.score_deadline)throw Error("score-deadline");
     const copy=countdownCopy(claim.stage,claim.challenger,claim.game,claim.deadline,Date.now(),dates.score_deadline);
     const res=await fetch("https://api.onesignal.com/notifications",{method:"POST",headers:{Authorization:"Key "+pushKey,"Content-Type":"application/json"},body:JSON.stringify({app_id:app,target_channel:"push",include_subscription_ids:ids,headings:{en:copy.title},contents:{en:copy.body},url:"https://g1lgamesh20.github.io/big-daddys-arcade/duel.html?challenge="+encodeURIComponent(claim.duel_id),idempotency_key:await stableUuid("duel-countdown:"+claim.duel_id+":"+claim.stage)}),signal:AbortSignal.timeout(12000)});
     const provider=await res.json();
     if(res.ok&&typeof provider?.id==="string"&&provider.id){status="sent";providerId=provider.id;}
    }
   }catch{ /* ambiguous outcomes held, not automatically replayed */ }
   const {data:finished,error:finishError}=await db.rpc("arcade_duel_finish_countdown",{p_duel:claim.duel_id,p_stage:claim.stage,p_status:status,p_provider_id:providerId});
   if(finishError||finished!==true||status==="failed")failed=true;
   results.push({duel_id:claim.duel_id,countdown_stage:claim.stage,countdown_push:finishError||finished!==true?"record-uncertain":status});
  }
 }

 if(duels?.length){
  let rows:ApprovedRow[];
  try{
   const res=await fetch("https://www.iScored.info/api/G1LGAMESH/getAllScores",{headers:{Accept:"application/json"},signal:AbortSignal.timeout(12000)});
   if(!res.ok)throw Error("feed");
   const raw=await res.json();if(!Array.isArray(raw?.scores))throw Error("shape");rows=raw.scores;
  }catch{return reply(503,{ok:false,reason:"approved-feed-unavailable"})}
  for(const duel of duels){
   try{
    const {data:identities,error}=await db.rpc("arcade_duel_operator_evidence_identity",{p_duel_id:duel.id,p_operator_id:operator});
    const i=identities?.[0];
    if(error||identities?.length!==1||!i?.opponent_handle||i.status!==duel.status||String(i.game_id)!==String(duel.game_id)||i.challenger_name!==duel.challenger_name||Date.parse(i.created_at)!==Date.parse(duel.created_at)||Date.parse(i.score_deadline)!==Date.parse(duel.score_deadline)){failed=true;results.push({duel_id:duel.id,status:"identity-unavailable"});continue;}
    const a=firstEligible(rows,duel.challenger_name,duel.game_id,duel.created_at,duel.score_deadline);
    const b=firstEligible(rows,i.opponent_handle,duel.game_id,duel.created_at,duel.score_deadline);
    const state=cutoffState(a,b,duel.score_deadline,Date.now());
    // Midnight remains the submission deadline; 9 AM Eastern is the approval grace cutoff.
    const ny=new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
    const local=(t:number)=>Object.fromEntries(ny.formatToParts(new Date(t)).filter(p=>p.type!=="literal").map(p=>[p.type,p.value]));
    const due=local(Date.parse(duel.score_deadline)), current=local(Date.now());
    const day=(p:Record<string,string>)=>p.year+p.month+p.day;
    const graceExpired=Date.now()>=Date.parse(duel.score_deadline)&&(day(current)>day(due)||(day(current)===day(due)&&Number(current.hour)>=9));
    if(state==="cutoff-review-required"&&graceExpired){
     const outcome=cutoffState(a,b,duel.score_deadline,Date.now(),true);
     if(dry){results.push({duel_id:duel.id,status:"automatic-no-show-ready",resolution_type:outcome});continue;}
     const {data:result,error:finalError}=await db.rpc("arcade_duel_finalize_no_show_automatic",{p_duel_id:duel.id,p_challenger_score:a?.score??null,p_opponent_score:b?.score??null,p_challenger_score_id:a?.id??null,p_opponent_score_id:b?.id??null,p_operator_id:operator});
     if(finalError||result?.ok!==true){if(result?.reason!=="not-open")failed=true;results.push({duel_id:duel.id,status:"automatic-finalization-not-applied"});continue;}
     results.push({duel_id:duel.id,status:"completed",resolution_type:outcome,winner:result.winner});continue;
    }
    if(state!=="played"){
     if(!dry){
      const {error:progressError}=await db.from("arcade_duel_public_events").update({challenger_locked_in:a!==null,opponent_locked_in:b!==null,live_scores_checked_at:new Date().toISOString()}).eq("duel_id",duel.id).eq("event_type","accepted");
      if(progressError){failed=true;results.push({duel_id:duel.id,status:"live-score-projection-failed"});}
      if(!progressError&&state==="awaiting-scores"&&duel.status==="accepted"&&Boolean(a)!==Boolean(b)&&pushKey){
       try{
        const side=a?"challenger":"opponent";
        const evidence=a||b;
        const name=a?duel.challenger_name:i.opponent_handle;
        const row=rows.find(r=>String(r.id)===evidence?.id&&String(r.game)===String(duel.game_id)&&String(r.name).trim().toUpperCase()===name.trim().toUpperCase());
        if(!row)throw Error("missing-score-time");
        const {data:recipient,error:claimError}=await db.rpc("arcade_duel_claim_progress",{p_duel_id:duel.id,p_side:side,p_submitted_at:new Date(submittedMillis(row.date)).toISOString()});
        if(claimError)throw Error("progress-claim");
        if(recipient){
         let status="failed",providerId:string|null=null;
         try{
          const {data:targets,error:targetError}=await db.rpc("arcade_personal_push_targets",{p_player_id:recipient});
          if(targetError)throw Error("targets");
          const ids=[...new Set((targets||[]).map((r:{subscription_id:string})=>r.subscription_id))];
          if(ids.some(id=>typeof id!=="string"||!/^[a-zA-Z0-9-]{8,200}$/.test(id)))throw Error("invalid-target");
          if(!ids.length)status="suppressed";
          else{
           const copy=progressCopy(side,name,duel.game_name,duel.id);
           const res=await fetch("https://api.onesignal.com/notifications",{method:"POST",headers:{Authorization:"Key "+pushKey,"Content-Type":"application/json"},body:JSON.stringify({app_id:app,target_channel:"push",include_subscription_ids:ids,headings:{en:copy.title},contents:{en:copy.body},url:"https://g1lgamesh20.github.io/big-daddys-arcade/duel.html?challenge="+encodeURIComponent(duel.id),idempotency_key:await stableUuid("duel-progress:"+duel.id)}),signal:AbortSignal.timeout(12000)});
           const provider=await res.json();
           if(res.ok&&typeof provider?.id==="string"&&provider.id){status="sent";providerId=provider.id;}
          }
         }catch{ /* ambiguous outcome is held, never replayed automatically */ }
         const {data:finished,error:finishError}=await db.rpc("arcade_duel_finish_progress",{p_duel_id:duel.id,p_status:status,p_provider_id:providerId});
         if(finishError||finished!==true||status==="failed")failed=true;
         results.push({duel_id:duel.id,progress_push:finishError||finished!==true?"record-uncertain":status});
        }
       }catch{failed=true;results.push({duel_id:duel.id,progress_push:"claim-or-verification-failed"});}
      }
     }
     if(state==="cutoff-review-required"&&!dry&&duel.status==="accepted"){
      const {data:marked,error:markError}=await db.rpc("arcade_duel_mark_awaiting_scores",{p_duel_id:duel.id,p_operator_id:operator});
      if(markError||marked!==true){failed=true;results.push({duel_id:duel.id,status:"cutoff-transition-failed"});continue;}
     }
     results.push({duel_id:duel.id,status:state});continue;
    }
    if(!a||!b)throw Error("missing played evidence");
    const event:CompletedEvent={event_key:"duel-public:"+duel.id+":completed",event_type:"completed",duel_id:duel.id,challenger_name:duel.challenger_name,opponent_name:i.opponent_handle,game_name:duel.game_name,challenger_score:a.score,opponent_score:b.score,winner_name:a.score>b.score?duel.challenger_name:b.score>a.score?i.opponent_handle:null};
    const roast=await completedRoast(event);
    if(dry){results.push({duel_id:duel.id,status:"ready",score_ids:[a.id,b.id],winner:event.winner_name,announcement:roast});continue;}
    const {data:result,error:finalError}=await db.rpc("arcade_duel_finalize_verified",{p_duel_id:duel.id,p_challenger_score:a.score,p_opponent_score:b.score,p_operator_id:operator});
    if(finalError||result?.ok!==true){if(result?.reason!=="not-accepted")failed=true;results.push({duel_id:duel.id,status:"finalization-not-applied"});continue;}
    results.push({duel_id:duel.id,status:"completed",winner:event.winner_name});
   }catch{failed=true;results.push({duel_id:duel.id,status:"verification-failed"});}
  }
 }
 if(dry)return reply(failed?503:200,{ok:!failed,dry_run:true,push_configured:!!pushKey,results});
 if(!pushKey)return reply(503,{ok:false,reason:"push-not-configured",results});
 // Outbox scans completed events independently, including a prior run that
 // stopped after finalization. Unclaimed events and recent uncertain claims may send using the same idempotency key.
 const {data:events,error:eventError}=await db.from("arcade_duel_public_events").select("event_key,event_type,duel_id,challenger_name,opponent_name,game_name,challenger_score,opponent_score,winner_name,resolution_type,push_delivered_at,push_claimed_at").eq("event_type","completed").is("push_delivered_at",null).or("push_claimed_at.is.null,and(push_claimed_at.lt."+new Date(Date.now()-300000).toISOString()+",occurred_at.gt."+new Date(Date.now()-86400000).toISOString()+")").order("occurred_at").limit(100);
 if(eventError)return reply(503,{ok:false,reason:"outbox-unavailable",results});
 for(const event of events||[]){
  try{
   const roast=await completedRoast({...event,push_claimed_at:null});
   let claimQuery=db.from("arcade_duel_public_events").update({push_claimed_at:new Date().toISOString()}).eq("event_key",event.event_key).is("push_delivered_at",null);
   claimQuery=event.push_claimed_at?claimQuery.eq("push_claimed_at",event.push_claimed_at):claimQuery.is("push_claimed_at",null);
   const {data:claim,error:claimError}=await claimQuery.select("event_key").maybeSingle();
   if(claimError)throw Error("claim");
   if(!claim)continue;
   const res=await fetch("https://api.onesignal.com/notifications",{method:"POST",headers:{Authorization:"Key "+pushKey,"Content-Type":"application/json"},body:JSON.stringify({app_id:app,target_channel:"push",included_segments:["All"],headings:{en:roast.title},contents:{en:roast.body.slice(0,220)},url:"https://g1lgamesh20.github.io/big-daddys-arcade/duel.html?result="+encodeURIComponent(event.duel_id),idempotency_key:await stableUuid(event.event_key)}),signal:AbortSignal.timeout(20000)});
   let provider;try{provider=await res.json()}catch{}
   if(!res.ok||typeof provider?.id!=="string"||!provider.id){failed=true;results.push({duel_id:event.duel_id,push:"provider-rejected-claim-held",http_status:res.status,provider_error_kind:JSON.stringify(provider?.errors||"").toLowerCase().includes("subscrib")?"subscription-or-segment":JSON.stringify(provider?.errors||"").toLowerCase().includes("idempot")?"idempotency":JSON.stringify(provider?.errors||"").toLowerCase().includes("segment")?"segment":"other"});continue;}
   const {data:recorded,error:recordError}=await db.from("arcade_duel_public_events").update({push_delivered_at:new Date().toISOString(),push_provider_id:provider.id}).eq("event_key",event.event_key).is("push_delivered_at",null).select("event_key").maybeSingle();
   if(recordError||!recorded){failed=true;results.push({duel_id:event.duel_id,push:"provider-accepted-record-uncertain"});continue;}
   results.push({duel_id:event.duel_id,push:"provider-accepted",provider_id:provider.id});
  }catch{failed=true;results.push({duel_id:event.duel_id,push:"failed-check-claim"});}
 }
 return reply(failed?503:200,{ok:!failed,results});
});
