// STAGED — not deployed. Authenticated Player Pass / OneSignal binding.
// Requires private schema migration and end-to-end revocation tests.
import { createClient } from "npm:@supabase/supabase-js@2";
const origin = "https://g1lgamesh20.github.io";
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
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply(405, { error: "Method not allowed" });
  if (req.headers.get("origin") !== origin) return reply(403, { error: "Origin denied" });
  if (!(req.headers.get("content-type") || "").startsWith("application/json"))
    return reply(415, { error: "JSON required" });
  const token = (req.headers.get("authorization") || "").match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return reply(401, { error: "Authentication required" });
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return reply(503, { error: "Unavailable" });
  const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: identity, error: authError } = await auth.auth.getUser(token);
  if (authError || !identity.user) return reply(401, { error: "Authentication required" });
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
  // The authenticated user's active Player Pass device is the sole identity authority.
  const { data: devices, error: deviceError } = await db.schema("arcade_private")
    .from("player_pass_devices").select("id").eq("auth_user_id", identity.user.id)
    .is("revoked_at", null).limit(2);
  if (deviceError) return reply(503, { error: "Unable to verify Player Pass" });
  if (!devices || devices.length !== 1) return reply(403, { error: "Active Player Pass required" });
  // Small private arcade: operator accepts Player Pass + device-reported subscription
  // as sufficient association. The subscription ID is NOT possession proof.
  // Never accept player initials or a player_id from the request body.
  const deviceId = devices[0].id;
  const registry = db.schema("arcade_private").from("player_push_subscriptions");
  if (body.action === "unbind") {
    // Only unbind this authenticated device's own subscription.
    const { error } = await registry.update({ revoked_at: new Date().toISOString() })
      .eq("device_id", deviceId).eq("subscription_id", sub).is("revoked_at", null);
    if (error) return reply(503, { error: "Unable to update subscription" });
    return reply(200, { ok: true, action: "unbind" });
  }
  // A subscription cannot be silently transferred from another device.
  const { data: existing, error: lookupError } = await registry
    .select("id,device_id,revoked_at").eq("subscription_id", sub).maybeSingle();
  if (lookupError) return reply(503, { error: "Unable to check subscription" });
  if (existing && existing.device_id !== deviceId)
    return reply(409, { error: "Subscription already associated with another device" });
  if (existing) {
    const { error } = await registry.update({ revoked_at: null, updated_at: new Date().toISOString() })
      .eq("id", existing.id).eq("device_id", deviceId);
    if (error) return reply(503, { error: "Unable to refresh subscription" });
  } else {
    const { error } = await registry.insert({ device_id: deviceId, subscription_id: sub });
    if (error) return reply(error.code === "23505" ? 409 : 503, { error: "Unable to associate subscription" });
  }
  return reply(200, { ok: true, action: "bind" });
});
