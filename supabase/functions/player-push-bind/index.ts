// REVIEW ONLY — staging-only, NOT deployed. Authenticated Player Pass / OneSignal binding.
// Requires private schema migration and end-to-end revocation tests.
import { createClient } from "npm:@supabase/supabase-js@2";
const origin = Deno.env.get("PERSONAL_PUSH_STAGING_ORIGIN");
const STAGING_URL = "https://ndpqwuqphxezbrvqboyw.supabase.co";
const cors = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
  "Vary": "Origin",
};
const reply = (status: number, value: object) =>
  new Response(JSON.stringify(value), { status, headers: cors });
Deno.serve(async (req: Request) => {
  const url = Deno.env.get("SUPABASE_URL");
  if (url !== STAGING_URL || Deno.env.get("PERSONAL_PUSH_ALLOWED_PROJECT_REF") !== "ndpqwuqphxezbrvqboyw" ||
      !origin.startsWith("https://") || origin.includes("/") && origin.slice(8).includes("/"))
    return reply(503, { error: "Staging-only configuration required" });
  if (req.headers.get("origin") !== origin) return reply(403, { error: "Origin denied" });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply(405, { error: "Method not allowed" });
  if (!(req.headers.get("content-type") || "").startsWith("application/json"))
    return reply(415, { error: "JSON required" });
  const token = (req.headers.get("authorization") || "").match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return reply(401, { error: "Authentication required" });
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return reply(503, { error: "Unavailable" });
  const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: identity, error: authError } = await auth.auth.getUser(token);
  if (authError || !identity.user || identity.user.is_anonymous) return reply(401, { error: "Authentication required" });
  let body: { action?: unknown; subscription_id?: unknown };
  try {
    const raw = await req.text();
    if (raw.length > 1024) return reply(413, { error: "Request too large" });
    body = JSON.parse(raw);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw Error();
  } catch { return reply(400, { error: "Invalid request" }); }
  if (body.action !== "bind" && body.action !== "unbind")
    return reply(400, { error: "Invalid action" });
  const sub = typeof body.subscription_id === "string" ? body.subscription_id.trim() : "";
  if (!/^[a-zA-Z0-9-]{8,200}$/.test(sub))
    return reply(400, { error: "Invalid subscription" });
  const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  // The public RPC is service_role-only and runs in one DB transaction.
  // The private schema stays unexposed to the Data API.
  const { data, error } = await db.rpc("arcade_personal_push_bind", {
    p_auth_user_id: identity.user.id,
    p_subscription_id: sub,
    p_action: body.action,
  });
  if (error) {
    if (/already associated/i.test(error.message)) return reply(409, { error: "Subscription already associated" });
    if (/Active Player Pass required/i.test(error.message)) return reply(403, { error: "Active Player Pass required" });
    console.error("Player push bind failed", error.code);
    return reply(503, { error: "Unable to update subscription" });
  }
  return reply(200, data ?? { ok: true });
});
