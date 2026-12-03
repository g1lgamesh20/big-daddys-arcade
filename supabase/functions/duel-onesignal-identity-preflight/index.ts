// DRAFT ONLY — NOT DEPLOYED. Fail-closed Player Pass identity preflight.
// No OneSignal login token, secret, provider API call, or push send is implemented.
// The OneSignal JWT signing contract must be verified before adding issuance.
import { createClient } from "npm:@supabase/supabase-js@2.95.0";

const ALLOWED_ORIGIN = "https://g1lgamesh20.github.io";
const cors = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

Deno.serve(async (req: Request) => {
  if (req.headers.get("origin") !== ALLOWED_ORIGIN) {
    return json(403, { error: "origin_not_allowed" });
  }
  if (req.method === "OPTIONS") return json(200, { ok: true });
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });
  const auth = req.headers.get("authorization") ?? "";
  if (!/^Bearer [^\s]+$/.test(auth)) return json(401, { error: "authentication_required" });
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !key) return json(503, { error: "configuration_unavailable" });
  try {
    const client = createClient(url, key, {
      global: { headers: { Authorization: auth } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    // getUser contacts the Auth service; do not trust browser-supplied user IDs.
    const { data: userData, error: userError } =
      await client.auth.getUser(auth.slice(7));
    if (userError || !userData?.user || userData.user.is_anonymous) {
      return json(401, { error: "authentication_required" });
    }
    // Dedicated user-scoped RPC requires active AND nonrevoked Player Pass.
    // Fail closed until the reviewed RPC is deployed in staging.
    const { data: eligible, error } =
      await client.rpc("arcade_duel_my_verified_identity");
    if (error) return json(503, { error: "player_pass_verification_unavailable" });
    if (eligible !== true) {
      return json(403, { error: "verified_player_pass_required" });
    }
    // No external ID or JWT returned until provider settings are verified.
    return json(200, {
      eligible: true,
      identity_token_issued: false,
      status: "provider_identity_verification_not_configured",
    });
  } catch (_) {
    return json(503, { error: "preflight_unavailable" });
  }
});
