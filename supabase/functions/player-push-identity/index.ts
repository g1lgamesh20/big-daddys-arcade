// REVIEW ONLY — do not deploy until OneSignal key and compatibility tests are complete.
// Server-side ES256 OneSignal identity JWT for a verified active Player Pass.
// No user-supplied handle, external ID or device ID is trusted.
import { createClient } from "npm:@supabase/supabase-js@2";
import { SignJWT, importPKCS8 } from "npm:jose@5.9.6";
const ORIGIN = "https://g1lgamesh20.github.io";
const APP_ID = "6aca5b1a-5845-489a-a739-4d979d7f7cb4";
const headers = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
  "Vary": "Origin",
};
const reply = (status: number, body: object) =>
  new Response(JSON.stringify(body), { status, headers });
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return reply(405, { error: "Method not allowed" });
  if (req.headers.get("origin") !== ORIGIN) return reply(403, { error: "Origin denied" });
  if (!(req.headers.get("content-type") || "").toLowerCase().startsWith("application/json"))
    return reply(415, { error: "JSON required" });
  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return reply(401, { error: "Authentication required" });
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const pem = Deno.env.get("ONESIGNAL_IDENTITY_VERIFICATION_PRIVATE_KEY");
  if (!url || !anon || !service || !pem) return reply(503, { error: "Identity verification not configured" });
  const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: identity, error: authError } = await auth.auth.getUser(token);
  if (authError || !identity.user) return reply(401, { error: "Authentication required" });
  const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: devices, error: deviceError } = await db.schema("arcade_private")
    .from("player_pass_devices").select("id,player_id")
    .eq("auth_user_id", identity.user.id).is("revoked_at", null).limit(2);
  if (deviceError) return reply(503, { error: "Player Pass verification unavailable" });
  if (!devices || devices.length !== 1) return reply(403, { error: "Active Player Pass required" });
  const { data: player, error: playerError } = await db.schema("arcade_private")
    .from("player_pass_players").select("iscored_handle")
    .eq("id", devices[0].player_id).single();
  if (playerError || !player || !/^[A-Z0-9 ]{1,24}$/.test(player.iscored_handle))
    return reply(403, { error: "Verified player required" });
  try {
    // Opaque, immutable player UUID avoids using a mutable display handle as an identity.
    const externalId = devices[0].player_id;
    const key = await importPKCS8(pem.replace(/\\n/g, "\n"), "ES256");
    const jwt = await new SignJWT({ identity: { external_id: externalId } })
      .setProtectedHeader({ alg: "ES256", typ: "JWT" })
      .setIssuer(APP_ID)
      .setExpirationTime("30m")
      .sign(key);
    return reply(200, { external_id: externalId, jwt });
  } catch (error) {
    console.error("OneSignal signing failed", error instanceof Error ? error.name : "unknown");
    return reply(503, { error: "Identity signing unavailable" });
  }
});
