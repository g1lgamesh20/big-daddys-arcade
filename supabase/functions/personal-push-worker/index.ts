// REVIEW ONLY — production-capable code; deploy only after credential-backed device testing.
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
  const {data:claimed,error:claimError}=await db.rpc("arcade_personal_push_claim",{p_cutoff:cutoff});
  if (claimError) return json(503,{error:"Unable to claim event"});
  const event=claimed?.[0];
  if (!event) return json(200,{ok:true,sent:0});
  if (event.kind !== "achievement") return json(503,{error:"Non-achievement delivery disabled"});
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
  const {data:rows,error:targetError}=await db.rpc("arcade_personal_push_targets",{
    p_player_id:event.recipient_player_id,
  });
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
    response=await fetch("https://api.onesignal.com/notifications",{
      method:"POST",
      headers:{"Content-Type":"application/json","Authorization":"Key "+apiKey},
      body:JSON.stringify({
        app_id:appId,target_channel:"push",include_subscription_ids:targets,
        headings:{en:event.title},contents:{en:event.body},
        url:event.kind==="achievement"&&/^achievement:[A-Za-z0-9:_-]{1,145}$/.test(event.event_key)
          ? "https://g1lgamesh20.github.io/big-daddys-arcade/#achievements?award="+encodeURIComponent(event.event_key.slice("achievement:".length))
          : event.target_url,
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
