// DRAFT ONLY — NOT DEPLOYED. Staging-only Player Pass identity issuer.
// Signing is OFF by default. No provider lookup or push send is implemented.
// Never enable on the live Supabase project or live OneSignal app.
import { createClient } from "npm:@supabase/supabase-js@2.95.0";
import { SignJWT, importPKCS8 } from "npm:jose@5.10.0";

const ALLOWED_ORIGIN = "https://g1lgamesh20.github.io";
const STAGING_SUPABASE_ORIGIN = "https://ndpqwuqphxezbrvqboyw.supabase.co";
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
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  // Hard project boundary: production Supabase must never issue Duel identity tokens.
  if (url !== STAGING_SUPABASE_ORIGIN) {
    return json(503, { error: "staging_project_required" });
  }
  if (!supabaseAnonKey) return json(503, { error: "configuration_unavailable" });
  try {
    const client = createClient(url, supabaseAnonKey, {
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
    // Hard-disabled by default. Never turn on until private-device enrollment,
    // provider API verification and existing anonymous push compatibility are tested.
    if (Deno.env.get("DUEL_IDENTITY_ISSUANCE_ENABLED") !== "true") {
      return json(200, {
        eligible: true, identity_token_issued: false,
        status: "identity_issuance_disabled",
      });
    }
    // Refuse signing for the existing production OneSignal app.
    // Staging-only until a migration is approved and verified.
    const appId = Deno.env.get("DUEL_STAGING_ONESIGNAL_APP_ID");
    const productionAppId = "6aca5b1a-5845-489a-a739-4d979d7f7cb4";
    if (!appId || appId.toLowerCase() === productionAppId ||
        Deno.env.get("DUEL_STAGING_PROVIDER_VERIFICATION_CONFIRMED") !== "true") {
      return json(503, { error: "staging_identity_verification_not_ready" });
    }
    const privatePem = Deno.env.get("ONESIGNAL_IDENTITY_VERIFICATION_PRIVATE_KEY");
    if (!appId || !/^[0-9a-f-]{36}$/i.test(appId) || !privatePem) {
      return json(503, { error: "identity_signing_unavailable" });
    }
    // Stable per-player alias derived ONLY from server-authenticated user ID.
    // Do not use the public iScored handle as the OneSignal external ID.
    const externalId = "arcade-pass:" + userData.user.id;
    const signingKey = await importPKCS8(privatePem.replace(/\\n/g, "\n"), "ES256");
    const token = await new SignJWT({ identity: { external_id: externalId } })
      .setProtectedHeader({ alg: "ES256", typ: "JWT" })
      .setIssuer(appId)
      .setExpirationTime(Math.floor(Date.now() / 1000) + 300)
      .sign(signingKey);
    return json(200, { eligible: true, identity_token_issued: true,
      external_id: externalId, token, expires_in: 300 });
  } catch (_) {
    return json(503, { error: "preflight_unavailable" });
  }
});
