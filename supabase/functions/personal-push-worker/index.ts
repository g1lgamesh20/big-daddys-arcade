// Production personal achievement worker. Authenticated legacy runner or single-use database cron nonce.
// No caller-supplied award or recipient data is accepted.
import { createClient } from "npm:@supabase/supabase-js@2";
import { planCommittedVerifiedLedgerAchievements,planVerifiedDuelAchievements,planVerifiedServerAwards,SERVER_AWARD_PUSH_START,toPersonalPushEnqueueArgs } from "./award-planner.js";
async function stableUuid(input:string):Promise<string> {
  const bytes=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(input)));
  bytes[6]=(bytes[6]&15)|80;
  bytes[8]=(bytes[8]&63)|128;
  const hex=[...bytes.slice(0,16)].map(x=>x.toString(16).padStart(2,"0")).join("");
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20,32)].join("-");
}
const json = (status: number, body: object) =>
  new Response(JSON.stringify(body), {status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json(405,{error:"Method not allowed"});
  const expected = Deno.env.get("PERSONAL_PUSH_WORKER_SECRET");
  const actual = req.headers.get("x-worker-secret");
  const nonce=req.headers.get("x-arcade-cron-nonce");
  let legacy=false;
  if(expected&&actual&&actual.length===expected.length){
    let mismatch=0;
    for(let i=0;i<expected.length;i++)mismatch|=expected.charCodeAt(i)^actual.charCodeAt(i);
    legacy=mismatch===0;
  }
  if(!legacy&&(!nonce||!/^[a-f0-9]{64}$/.test(nonce)))return json(401,{error:"Unauthorized"});
  const url=Deno.env.get("SUPABASE_URL");
  const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const cutoff=Deno.env.get("PERSONAL_PUSH_ACTIVATED_AT");
  if (!url || !key || !cutoff || !Number.isFinite(Date.parse(cutoff)))
    return json(503,{error:"Worker not configured"});
  // Dry-run cannot reserve or send. Live mode requires a separate explicit flag.
  if (Deno.env.get("PERSONAL_PUSH_SEND_ENABLED") !== "true")
    return json(200,{ok:true,mode:"dry-run",sent:0,note:"Delivery disabled"});
  // Production requires an independent, explicit project approval. Never
  // infer approval from the Supabase URL, an enqueue flag, or a browser token.
  const allowedProject=Deno.env.get("PERSONAL_PUSH_ALLOWED_PROJECT_REF");
  const staging=url==="https://ndpqwuqphxezbrvqboyw.supabase.co" &&
    allowedProject==="ndpqwuqphxezbrvqboyw";
  const production=url==="https://jrqzwlowxofnyqpmjgkg.supabase.co" &&
    allowedProject==="jrqzwlowxofnyqpmjgkg" &&
    Deno.env.get("PERSONAL_PUSH_PRODUCTION_SEND_APPROVED")==="true";
  if (!staging && !production)
    return json(503,{error:"Project not approved for delivery"});
  if (Deno.env.get("PERSONAL_PUSH_ACHIEVEMENT_DELIVERY_APPROVED") !== "true")
    return json(503,{error:"Achievement delivery not approved"});
  const appId=Deno.env.get("ONESIGNAL_APP_ID");
  const apiKey=Deno.env.get("ONESIGNAL_REST_API_KEY");
  if (!appId || !apiKey) return json(503,{error:"Provider unavailable"});
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  if(!legacy){
    if(!production)return json(401,{error:"Unauthorized"});
    const used=await db.rpc("arcade_personal_push_cron_claim",{p_nonce:nonce});
    if(used.error||used.data!==true)return json(401,{error:"Unauthorized"});
  }
  const started=Date.now();
  let scanned=0,scanErrors=0;
  // Only the authenticated database scheduler runs recovery scans. Each source
  // is independently trusted/read-only, and an unavailable source cannot block delivery.
  if(!legacy){
    try{
      const floor=Date.parse(cutoff)>Date.parse(SERVER_AWARD_PUSH_START)?cutoff:SERVER_AWARD_PUSH_START;
      const state=await db.rpc("arcade_personal_push_scan_state",{p_floor:floor});
      if(state.error||!state.data)throw Error("Scan state unavailable");
      const keys=new Set(state.data.keys||[]);
      const players=new Set(state.data.players||[]);
      const sources=await Promise.allSettled([
        (async()=>{const r=await fetch("https://raw.githubusercontent.com/g1lgamesh20/big-daddys-arcade/main/verified-challenge-awards.json",{cache:"no-store",signal:AbortSignal.timeout(7000)});if(!r.ok)throw Error("Ledger unavailable");return planCommittedVerifiedLedgerAchievements({ledger:await r.json(),cutoff});})(),
        (async()=>{const r=await db.rpc("arcade_duel_achievement_push_source",{p_cutoff:cutoff});if(r.error)throw Error("Duel source unavailable");return planVerifiedDuelAchievements(r.data,cutoff);})(),
        Promise.resolve().then(()=>planVerifiedServerAwards(state.data.trivia,cutoff,"trivia")),
        Promise.resolve().then(()=>planVerifiedServerAwards(state.data.hero,cutoff,"hero"))
      ]);
      scanErrors=sources.filter(r=>r.status==="rejected").length;
      const events=sources.flatMap(r=>r.status==="fulfilled"?r.value:[]).filter(a=>!keys.has(a.event_key)&&players.has(a.recipient_handle));
      events.sort((a,b)=>Date.parse(a.occurred_at)-Date.parse(b.occurred_at));
      for(const event of events.slice(0,30)){
        if(Date.now()-started>14000)break;
        const args=toPersonalPushEnqueueArgs(event,cutoff);
        if(!args)continue;
        const r=await db.rpc("arcade_personal_push_enqueue_v2",args);
        if(r.error||!["inserted","duplicate"].includes(r.data)){scanErrors++;continue;}
        if(r.data==="inserted")scanned++;
      }
    }catch{scanErrors++;}
  }
  if(scanErrors)console.error("Personal award source scan errors",scanErrors);
  async function deliverOne(){
  const {data:claimed,error:claimError}=await db.rpc("arcade_personal_push_claim",{p_cutoff:cutoff});
  if (claimError) return json(503,{error:"Unable to claim event"});
  let event=claimed?.[0];
  // Private shared-thread notifications have their own transactional claim table.
  // Only the already-approved production cron may claim these, never a legacy caller.
  if(!event&&!legacy&&production){
    const r=await db.rpc("arcade_activity_push_claim");
    if(r.error)return json(503,{error:"Unable to claim private social alert"});
    event=r.data?.[0];
  }
  if(!event&&!legacy&&production){
    const r=await db.rpc("arcade_moment_broadcast_claim");
    if(r.error)return json(503,{error:"Unable to claim Moment announcement"});
    event=r.data?.[0];
  }
  if (!event) return json(200,{ok:true,sent:0,empty:true});
  if (event.kind !== "achievement" && !((event.kind==="activity"||event.kind==="moment_broadcast")&&!legacy&&production)) return json(503,{error:"Unsupported delivery kind"});
  async function finish(status:string,providerId:string|null=null,error:string|null=null) {
    const result=await db.rpc(event.kind==="moment_broadcast"?"arcade_moment_broadcast_finish":event.kind==="activity"?"arcade_activity_push_finish":"arcade_personal_push_finish",{
      p_id:event.id,p_status:status,p_provider_id:providerId,p_error:error,
    });
    if (result.error || result.data !== true) {
      console.error("Unable to finish push event",result.error?.code ?? "not-reserved");
      return false;
    }
    return true;
  }
  const {data:rows,error:targetError}=await (event.kind==="moment_broadcast"
    ? db.rpc("arcade_moment_broadcast_targets",{p_post_id:event.id})
    : db.rpc("arcade_personal_push_targets",{p_player_id:event.recipient_player_id}));
  if (targetError) {
    await finish("failed",null,"Recipient resolution failed");
    return json(503,{error:"Target lookup failed"});
  }
  const targets=[...new Set((rows||[]).map((r:{subscription_id:string})=>r.subscription_id))];
  if (targets.some(id=>typeof id!=="string" || !/^[a-zA-Z0-9-]{8,200}$/.test(id))) {
    await finish("failed",null,"Invalid provider subscription");
    return json(503,{error:"Invalid recipient target"});
  }
  if (!/^[a-zA-Z0-9:_-]{1,160}$/.test(event.event_key)) {
    await finish("failed",null,"Invalid event key");
    return json(503,{error:"Invalid event"});
  }
  if (!targets.length) {
    if (!(await finish("suppressed"))) return json(503,{error:"Unable to record suppression"});
    return json(200,{ok:true,sent:0,suppressed:true});
  }
  // Only provider-assigned subscription IDs, never a broad segment or mutable tags.
  // Do not log recipient IDs or provider credentials.
  let response:Response;
  try {
    const notificationKey=await stableUuid(event.recipient_player_id+":"+event.event_key);
    response=await fetch("https://api.onesignal.com/notifications",{
      method:"POST",signal:AbortSignal.timeout(8000),
      headers:{"Content-Type":"application/json","Authorization":"Key "+apiKey},
      body:JSON.stringify({
        app_id:appId,target_channel:"push",include_subscription_ids:targets,
        headings:{en:event.title},contents:{en:event.body},
        url:event.kind==="achievement"&&/^achievement:[A-Za-z0-9:_-]{1,145}$/.test(event.event_key)
          ? "https://g1lgamesh20.github.io/big-daddys-arcade/#achievements?award="+encodeURIComponent(event.event_key.slice("achievement:".length))
          : event.target_url,
        // Deterministic across retries; provider can suppress duplicate requests.
        idempotency_key:notificationKey,
        // Each personal trophy is a separate transactional notification.
        web_push_topic:notificationKey, enable_frequency_cap:false, priority:10, ttl:604800,
      }),
    });
  } catch {
    // Network uncertainty: never auto-retry an ambiguous provider outcome.
    await finish("failed",null,"Provider outcome uncertain");
    return json(502,{error:"Provider unavailable"});
  }
  let result:{id?:string;errors?:unknown;recipients?:number}={};
  try {result=await response.json();} catch { /* provider returned invalid JSON */ }
  if (!response.ok || !result.id || result.recipients===0) {
    await finish("failed",null,"Provider rejected request (HTTP "+response.status+")");
    return json(502,{error:"Provider rejected request"});
  }
  // A provider acceptance is not a successful local delivery record until
  // the outbox transition is durably committed. Never report success otherwise.
  if (!(await finish("sent",result.id)))
    return json(503,{error:"Provider accepted; delivery record needs reconciliation"});
  return json(200,{ok:true,sent:1});
  }
  // SKIP LOCKED in the claim RPC makes overlapping recovery runners safe.
  let sent=0,failed=0,suppressed=0;
  for(let i=0;i<10&&Date.now()-started<(legacy?12000:35000);i++){
    const result=await deliverOne(),body=await result.json();
    if(body.empty)break;
    if(result.status===503)return json(503,{ok:false,sent,failed,suppressed,scanned,scanErrors,error:body.error});
    if(!result.ok){failed++;continue;}
    if(body.suppressed)suppressed++;
    sent+=Number(body.sent||0);
  }
  return json(200,{ok:failed===0&&scanErrors===0,sent,failed,suppressed,scanned,scanErrors});
});
