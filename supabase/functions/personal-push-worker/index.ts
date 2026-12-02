// REVIEW ONLY — do not deploy until staging verification and DON-only approval.
// POST is restricted to a server-owned secret; never expose this function to browsers.
import { createClient } from "npm:@supabase/supabase-js@2";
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
  if (!expected || !actual || actual.length !== expected.length) return json(401,{error:"Unauthorized"});
  // Constant-time comparison of fixed-length secrets.
  let mismatch=0;
  for (let i=0;i<expected.length;i++) mismatch |= expected.charCodeAt(i)^actual.charCodeAt(i);
  if (mismatch) return json(401,{error:"Unauthorized"});
  const url=Deno.env.get("SUPABASE_URL");
  const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const cutoff=Deno.env.get("PERSONAL_PUSH_ACTIVATED_AT");
  if (!url || !key || !cutoff || !Number.isFinite(Date.parse(cutoff)))
    return json(503,{error:"Worker not configured"});
  // Dry-run cannot reserve or send. Live mode requires a separate explicit flag.
  if (Deno.env.get("PERSONAL_PUSH_SEND_ENABLED") !== "true")
    return json(200,{ok:true,mode:"dry-run",sent:0,note:"Delivery disabled"});
  // Retain the hard stop until recipient device registration and a real
  // credential-backed staging send have been independently verified.
  return json(503,{error:"Personal push verification not yet integrated"});
  // TODO (review-only): remove only after end-to-end device test and approval.
  // Staging-only guard is intentionally preserved behind this barrier.
  if (url !== "https://ndpqwuqphxezbrvqboyw.supabase.co" ||
      Deno.env.get("PERSONAL_PUSH_ALLOWED_PROJECT_REF") !== "ndpqwuqphxezbrvqboyw")
    return json(503,{error:"Staging-only worker restriction"});
  if (Deno.env.get("PERSONAL_PUSH_ACHIEVEMENT_DELIVERY_APPROVED") !== "true")
    return json(503,{error:"Achievement delivery not approved"});
  const appId=Deno.env.get("ONESIGNAL_APP_ID");
  const apiKey=Deno.env.get("ONESIGNAL_REST_API_KEY");
  if (!appId || !apiKey) return json(503,{error:"Provider unavailable"});
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:claimed,error:claimError}=await db.rpc("arcade_personal_push_claim",{p_cutoff:cutoff});
  if (claimError) return json(503,{error:"Unable to claim event"});
  const event=claimed?.[0];
  if (!event) return json(200,{ok:true,sent:0});\n  if (event.kind !== "achievement") return json(503,{error:"Non-achievement delivery disabled"});
  async function finish(status:string,providerId:string|null=null,error:string|null=null) {
    const result=await db.rpc("arcade_personal_push_finish",{
      p_id:event.id,p_status:status,p_provider_id:providerId,p_error:error,
    });
    if (result.error || result.data !== true) {
      console.error("Unable to finish push event",result.error?.code ?? "not-reserved");
      return false;
    }
    return true;
  }
  // Social pushes require an explicitly initialized, enabled preference.
  // Missing preference, lookup error, or a disabled toggle must fail closed.
  // Achievement sends remain blocked by the independent verification barrier above.
  if (event.kind==="medal_trash_talk" || event.kind==="medal_props") {
    const {data:allowed,error:preferenceError}=await db.rpc("arcade_personal_push_preference",{
      p_player_id:event.recipient_player_id,p_kind:event.kind,
    });
    if (preferenceError) {
      await finish("failed",null,"Preference lookup failed");
      return json(503,{error:"Preference lookup failed"});
    }
    if (allowed !== true) {
      if (!(await finish("suppressed",null,"Personal push preference disabled or unknown")))
        return json(503,{error:"Unable to record preference suppression"});
      return json(200,{ok:true,sent:0,suppressed:true});
    }
  }
  const {data:rows,error:targetError}=await db.rpc("arcade_personal_push_targets",{
    p_player_id:event.recipient_player_id,
  });
  if (targetError) { await finish("failed",null,"Recipient resolution failed"); return json(503,{error:"Target lookup failed"}); }
  const targets=[...new Set((rows||[]).map((r:{subscription_id:string})=>r.subscription_id))];
  if (!/^[a-zA-Z0-9:_-]{1,160}$/.test(event.event_key)) {
    await finish("failed",null,"Invalid event key");
    return json(503,{error:"Invalid event"});
  }
  if (!targets.length) {await finish("suppressed");return json(200,{ok:true,sent:0,suppressed:true});}
  // Only provider-assigned subscription IDs, never a broad segment or mutable tags.
  // Do not log recipient IDs or provider credentials.
  let response:Response;
  try {
    response=await fetch("https://api.onesignal.com/notifications",{
      method:"POST",
      headers:{"Content-Type":"application/json","Authorization":"Key "+apiKey},
      body:JSON.stringify({
        app_id:appId,target_channel:"push",include_subscription_ids:targets,
        headings:{en:event.title},contents:{en:event.body},
        url:event.target_url,
        // Deterministic across retries; provider can suppress duplicate requests.
        idempotency_key:await stableUuid(event.recipient_player_id+":"+event.event_key),
      }),
    });
  } catch {
    // Network uncertainty: never auto-retry an ambiguous provider outcome.
    await finish("failed",null,"Provider outcome uncertain");
    return json(502,{error:"Provider unavailable"});
  }
  let result:{id?:string;errors?:unknown}={};
  try {result=await response.json();} catch { /* provider returned invalid JSON */ }
  if (!response.ok || !result.id) {
    await finish("failed",null,"Provider rejected request");
    return json(502,{error:"Provider rejected request"});
  }
  // A provider acceptance is not a successful local delivery record until
  // the outbox transition is durably committed. Never report success otherwise.
  if (!(await finish("sent",result.id)))
    return json(503,{error:"Provider accepted; delivery record needs reconciliation"});
  return json(200,{ok:true,sent:1});
});
