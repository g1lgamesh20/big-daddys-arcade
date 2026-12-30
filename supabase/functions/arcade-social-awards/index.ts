import {evaluateSocialActivity,validPlayer} from './rules.mjs';
const origin="https://g1lgamesh20.github.io";
const cors={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"GET, OPTIONS","Access-Control-Allow-Headers":"content-type","Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"};
const respond=(status:number,payload:unknown)=>new Response(JSON.stringify(payload),{status,headers:cors});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="GET")return respond(405,{error:"GET only"});
 if(req.headers.get("origin")&&req.headers.get("origin")!==origin)return respond(403,{error:"Origin not permitted"});
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!key)return respond(503,{error:"Awards unavailable"});
 try{
  const events:any[]=[];
  // Use stable keyset pagination rather than an offset or assuming a server
  // will honor a limit above its configured maximum. The audit is append-only.
  let lastId=0;
  for(;;){
   const response=await fetch(url+"/rest/v1/arcade_social_trophy_events?select=id,source_type,source_id,kind,player_initials,score_id,reaction,occurred_at&order=id.asc&id=gt."+lastId+"&limit=1000",{
    headers:{"apikey":key,"Authorization":"Bearer "+key},signal:AbortSignal.timeout(8000)
   });
   if(!response.ok)throw new Error("Event lookup failed");
   const rows=await response.json();
   if(!Array.isArray(rows))throw new Error("Malformed event history");
   if(!rows.length)break;
   for(const e of rows){
    if(!Number.isSafeInteger(e?.id)||e.id<=lastId)throw new Error("Invalid event ordering");
    events.push(e);lastId=e.id;
   }
  }
  // Separate verified-Player-Pass activity journal; identity and content remain private.
  let newAfter=0;
  for(;;){
   const newer=await fetch(url+"/rest/v1/rpc/arcade_moments_award_evidence?order=id.asc&id=gt."+newAfter+"&limit=1000",{
    method:"POST",headers:{"apikey":key,"Authorization":"Bearer "+key,"Content-Type":"application/json"},body:"{}",signal:AbortSignal.timeout(8000)
   });
   if(!newer.ok)throw Error("Verified activity lookup failed");
   const newRows=await newer.json();if(!Array.isArray(newRows))throw Error("Invalid verified activity history");
   if(!newRows.length)break;
   for(const e of newRows){if(!Number.isSafeInteger(e?.id)||e.id<=newAfter)throw Error("Invalid verified activity ordering");events.push(e);newAfter=e.id;}
  }
  const scorer=new Map<string,string>();
  if(events.some(e=>e.kind==="give_props"&&e.source_type==="reaction")){
   const result=await fetch("https://www.iScored.info/api/G1LGAMESH/getAllScores",{signal:AbortSignal.timeout(9000)});
   if(!result.ok)throw new Error("Score owner lookup failed");
   const feed=await result.json();
   if(!Array.isArray(feed?.scores))throw new Error("Invalid approved score feed");
   for(const s of feed.scores){
    const id=String(s?.id??"");
    if(id&&validPlayer(s?.name))scorer.set(id,s.name.trim().toUpperCase());
   }
  }
  const {awards,progress}=evaluateSocialActivity(events,scorer);
  // Other consumers retain the original awards-only contract. Only the gallery
  // requests aggregate progress. Failure of the supplemental RPC never blocks awards.
  let competitive_progress=null;
  if(new URL(req.url).searchParams.get("progress")==="1"){
   try{
    const result=await fetch(url+"/rest/v1/rpc/arcade_trophy_progress_metrics",{method:"POST",headers:{"apikey":key,"Authorization":"Bearer "+key,"Content-Type":"application/json"},body:"{}",signal:AbortSignal.timeout(5000)});
    if(result.ok){const rows=await result.json();if(Array.isArray(rows))competitive_progress=rows;}
   }catch(e){console.warn("Supplemental trophy progress unavailable",String(e));}
  }
  return respond(200,{schema_version:1,awards,award_count:awards.length,prospective_only:true,progress,competitive_progress});
 }catch(e){console.error("Social award evaluation",String(e));return respond(503,{error:"Social trophies temporarily unavailable"});}
});
